import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { isDeepStrictEqual, parseArgs } from 'node:util';

const { values: { fixture, view } } = parseArgs({ options: {
  fixture: { type: 'string', default: 'text' },
  view: { type: 'string', default: 'review' },
} });

async function verify() {
  if (!/^[a-zA-Z0-9_-]+(?:\.local)?$/.test(fixture) || !['review', 'scroll'].includes(view)) {
    throw new Error('Use --fixture <name> and --view review|scroll.');
  }
  const file = `dev/reader-fixtures/${fixture}.json`;
  const raw = JSON.parse(await readFile(file, 'utf8'));
  const ids = (Array.isArray(raw.items) ? raw.items : [raw]).map(item => item.id);
  if (!ids.length || ids.some(id => !Number.isSafeInteger(id) || id < 1) || new Set(ids).size !== ids.length) {
    throw new Error(`Expected unique positive item IDs in ${file}.`);
  }

  const { createServer: createVite } = await import('vite');
  await mkdir('.verification', { recursive: true });
  const output = await mkdtemp(resolve('.verification', `${fixture}-${view}-`));
  console.log(`Run directory: ${output}`);
  const cacheDir = await mkdtemp(resolve('node_modules/.vite-verify-'));
  let vite;
  const server = createServer();
  try {
    vite = await createVite({
      cacheDir, logLevel: 'error',
      // Vite otherwise uses a shared WebSocket port even with HMR disabled.
      server: { middlewareMode: true, ws: { server }, hmr: false, watch: null },
      // Never forward a missing mock to the normal development proxies.
      plugins: [{ name: 'verify-local-only', configResolved(config) { config.server.proxy = undefined; } }],
    });
    server.on('request', (request, response) => {
      if (/^\/(api|bff)\//.test(request.url)) return response.writeHead(503).end();
      vite.middlewares(request, response);
    }).listen(0, '127.0.0.1');
    await once(server, 'listening');
    const base = `http://127.0.0.1:${server.address().port}`;
    console.log(`Checking ${base}/__verify/${fixture}/reader?view=${view} with items ${ids}`);
    const child = spawn(process.execPath, [
      '.agents/skills/verify-ui/scripts/capture.mjs', '--fixture', fixture, '--view', view,
      '--base-url', base, '--output', output,
    ], { stdio: 'inherit', timeout: 120_000 });
    const interrupt = () => child.kill('SIGTERM');
    process.once('SIGINT', interrupt);
    process.once('SIGTERM', interrupt);
    const [code, signal] = await once(child, 'close');
    process.off('SIGINT', interrupt);
    process.off('SIGTERM', interrupt);
    if (code !== 0) throw new Error(`Capture failed (${signal ?? code}). Check diagnostics in ${output}.`);
    const report = JSON.parse(await readFile(join(output, 'report.json'), 'utf8'));
    if (report.status !== 'captured' || report.viewports.length !== 3 || report.viewports.some(v =>
      v.errors.length || v.screenshots.length !== (view === 'review' ? 2 : 1)
      || v.diagnostics.fixture.name !== fixture || v.diagnostics.fixture.blockedRequests.length
      || !isDeepStrictEqual(v.diagnostics.fixture.itemIds, ids))) {
      throw new Error(`Incomplete evidence or fixture mismatch in ${output}/report.json`);
    }
  } finally {
    server.close();
    server.closeAllConnections();
    await vite?.close();
    await rm(cacheDir, { recursive: true, force: true });
  }
}

verify().catch(error => {
  console.error(error.code === 'ERR_MODULE_NOT_FOUND' ? 'Install dependencies with npm ci.' : error.message);
  process.exitCode = 1;
});
