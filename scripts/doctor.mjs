import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createConnection } from 'node:net';
import { parseArgs } from 'node:util';

function git(...args) {
  const result = spawnSync('git', args, { encoding: 'utf8' });
  return result.status === 0 ? result.stdout.trim() : null;
}

export function listener(port) {
  return new Promise(resolve => {
    const socket = createConnection({ host: '127.0.0.1', port });
    function finish(state) {
      socket.destroy();
      resolve(state);
    }
    socket.setTimeout(800, () => finish('timeout'));
    socket.once('connect', () => finish('listening'));
    socket.once('error', error => finish(error.code === 'ECONNREFUSED' ? 'no listener' : error.code));
  });
}

async function chromiumCheck(issues) {
  try {
    const { chromium } = await import('@playwright/test');
    const browser = await chromium.launch({ timeout: 5000 });
    try {
      return browser.version();
    } finally {
      await browser.close();
    }
  } catch (error) {
    issues.push('Chromium launch failed. Check the error and run npm run test:e2e:install if missing.');
    return error.message.split('\n')[0];
  }
}

const commands = {
  unit: 'npm test -- dev/apiProxy.test.ts',
  desktop: 'npm run test:e2e -- e2e/reader-fixtures.spec.ts --project=chromium',
  responsive: 'npm run test:e2e -- e2e/responsive.spec.ts',
  bff: 'npm run test:e2e -- e2e/bff-integration.spec.ts --project=bff-integration',
  full: 'npm run check',
};

async function diagnose() {
  const issues = [];
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major < 22 || (major === 22 && minor < 22)) issues.push(`Use Node ${pkg.engines.node}.`);
  const root = git('rev-parse', '--show-toplevel');
  const branch = git('branch', '--show-current') || git('rev-parse', '--short', 'HEAD');
  const base = ['origin/dev', 'dev'].find(ref => git('rev-parse', '--verify', ref + '^{commit}')) ?? null;
  if (!root) issues.push('Run inside the frontend Git checkout.');
  else if (!base) issues.push('Fetch the PR base with git fetch origin dev.');
  const configs = readdirSync('.').filter(name => /^(?:(?:vite|vitest|eslint|playwright)\.config\.|tsconfig\.)/.test(name));
  const directories = ['src/react', 'src/dev', 'shared', 'server', 'dev/reader-fixtures', 'e2e', 'scripts'].filter(existsSync);
  const missing = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })
    .filter(name => !existsSync(`node_modules/${name}/package.json`));
  const missingBins = ['eslint', 'tsc', 'tsx', 'vite', 'vitest', 'playwright']
    .filter(name => !existsSync(`node_modules/.bin/${name}`));
  if (missing.length || missingBins.length) issues.push('Restore local dependencies with npm ci.');
  const chromium = missing.includes('@playwright/test') ? 'unavailable' : await chromiumCheck(issues);
  const ports = new Set([3000, 3100, 4200, 4300, 4301, 4400]);
  for (const key of ['FRONT_PORT', 'BFF_PORT', 'PORT']) {
    if (!process.env[key]) continue;
    const port = Number(process.env[key]);
    if (Number.isInteger(port) && port > 0 && port <= 65535) ports.add(port);
    else issues.push(`Invalid ${key}. Use a port between 1 and 65535.`);
  }
  const loopback = Object.fromEntries(await Promise.all([...ports].map(async port => [port, await listener(port)])));
  return { root, branch, prTarget: 'dev', base, node: process.version, configs, directories,
    missing, missingBins, chromium, loopback, commands, issues };
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { json: { type: 'boolean' } } });
  const result = await diagnose();
  if (values.json) console.log(JSON.stringify(result, null, 2));
  else {
    for (const [key, value] of Object.entries(result)) {
      if (Array.isArray(value) && !value.length) continue;
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        console.log(key);
        for (const [name, detail] of Object.entries(value)) console.log(' ', name, detail);
      } else {
        console.log(key, Array.isArray(value) ? value.join(', ') : value);
      }
    }
  }
  if (result.issues.length) process.exitCode = 1;
}
