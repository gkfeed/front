import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

import { REMOTE_REQUEST_TIMEOUT_MS } from '../timeouts.js';
import { responseTooLarge } from './bodyAdapters.js';
import { startGuardedProxy, type GuardedProxy } from './guardedProxy.js';
import { fetchPublicResponse } from './remoteHttp.js';
import { readHtmlBody } from './previewBodyReaders.js';
import { TWITTERBOT_USER_AGENT } from './previewFetchers.js';
import { PreviewError } from './errors.js';
import type { RequestExecutionContext } from '../application/requestExecutionContext.js';

// HLTV match pages include a long history/stats section and are commonly
// larger than the generic preview limit.
export const MAX_HLTV_RESPONSE_BYTES = 8_000_000;

// Leaves room for TLS overhead and redirects; the page size is checked exactly afterwards.
const MAX_HLTV_DOWNLOAD_BYTES = MAX_HLTV_RESPONSE_BYTES + 500_000;

// aria2c unpacks gzip responses even if it did not ask for them, so the proxy limit
// alone does not bound the file. Ignoring XFSZ turns the limit into a write error.
const RUN_ARIA2C = `trap '' XFSZ; ulimit -f ${Math.ceil(MAX_HLTV_DOWNLOAD_BYTES / 512)} && exec aria2c "$@"`;

const execFileAsync = promisify(execFile);

export interface HltvRawPage {
  html: string;
  url: URL;
  cookieHeader?: string;
  cookiesPath?: string;
  cleanup: () => Promise<void>;
}

export async function fetchHltvPageViaPublicHttp(
  url: URL,
  context?: RequestExecutionContext,
): Promise<HltvRawPage> {
  const requestOptions = {
    accept: 'text/html,application/xhtml+xml',
    userAgent: TWITTERBOT_USER_AGENT,
    invalidRedirectMessage: 'The HLTV page returned an invalid redirect',
    tooManyRedirectsMessage: 'The HLTV page redirected too many times',
    upstreamMessage: (status: number) => `The HLTV page returned HTTP ${status}`,
    fetchFailedMessage: (timedOut: boolean) => timedOut
      ? 'The HLTV page took too long to respond'
      : 'The HLTV page could not be fetched',
    fetchFailedCode: 'fetch_failed',
    maxRedirects: 5,
  };
  const response = context
    ? await fetchPublicResponse(url, requestOptions, context)
    : await fetchPublicResponse(url, requestOptions);
  const html = await readHtmlBody(response, { maxBytes: MAX_HLTV_RESPONSE_BYTES, context });

  return {
    html,
    url: response.url,
    cookieHeader: getCookieHeader(response.headers['set-cookie']),
    cleanup: async () => {},
  };
}

export async function fetchHltvPageViaAria2c(
  url: URL,
  context?: RequestExecutionContext,
): Promise<HltvRawPage> {
  const directory = await mkdtemp(join(tmpdir(), 'gkfeed-hltv-'));
  const output = join(directory, 'response');
  const cookies = join(directory, 'cookies.txt');
  let keepDirectory = false;
  let proxy: GuardedProxy | undefined;

  try {
    const timeoutMs = context?.remainingMs(REMOTE_REQUEST_TIMEOUT_MS) ?? REMOTE_REQUEST_TIMEOUT_MS;
    if (timeoutMs <= 0 || context?.signal.aborted) {
      throw new PreviewError('The HLTV page took too long to respond', 'fetch_failed');
    }
    proxy = await startGuardedProxy(MAX_HLTV_DOWNLOAD_BYTES, context);
    let downloadError: unknown;
    await execFileAsync('sh', [
      '-c',
      RUN_ARIA2C,
      'aria2c',
      '--no-conf=true',
      '--no-netrc=true',
      // aria2c follows redirects itself, so every connection has to pass the guard.
      `--all-proxy=${proxy.url}`,
      '--proxy-method=tunnel',
      '--no-proxy=',
      // Torrent and metalink responses would otherwise start further downloads.
      '--follow-torrent=false',
      '--follow-metalink=false',
      '--file-allocation=none',
      '--quiet=true',
      '--allow-overwrite=true',
      '--auto-file-renaming=false',
      '--max-tries=1',
      '--connect-timeout=8',
      '--timeout=8',
      '--save-cookies',
      cookies,
      '--header',
      `User-Agent: ${TWITTERBOT_USER_AGENT}`,
      '--dir',
      directory,
      '--out',
      'response',
      url.href,
    ], {
      env: environmentWithoutProxies(),
      timeout: timeoutMs,
      signal: context?.signal,
    }).catch((error: unknown) => {
      downloadError = error;
    });

    if (proxy.limitExceeded || (await stat(output)).size > MAX_HLTV_RESPONSE_BYTES) {
      throw responseTooLarge();
    }
    if (downloadError) throw downloadError;
    const html = (await readFile(output)).toString('utf8');
    keepDirectory = true;
    return {
      html,
      url,
      cookiesPath: cookies,
      cleanup: async () => {
        await rm(directory, { recursive: true, force: true });
      },
    };
  } catch (error) {
    if (error instanceof PreviewError) throw error;
    throw new PreviewError('The HLTV page could not be fetched', 'fetch_failed');
  } finally {
    await proxy?.close();
    if (!keepDirectory) await rm(directory, { recursive: true, force: true });
  }
}

// aria2c prefers variables such as https_proxy over --all-proxy.
function environmentWithoutProxies(): NodeJS.ProcessEnv {
  return Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !/_proxy$/i.test(name)),
  );
}

function getCookieHeader(setCookie: string[] | undefined): string | undefined {
  const cookies = (setCookie ?? [])
    .map((cookie) => cookie.split(';', 1)[0])
    .filter((cookie) => cookie.includes('='));
  return cookies.length > 0 ? cookies.join('; ') : undefined;
}
