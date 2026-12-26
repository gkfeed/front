import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, realpath } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import { createServer as createVite } from 'vite';

test('capture rejects a different fixture or checkout even when the name matches', async t => {
  const server = createServer();
  const vite = await createVite({ server: { middlewareMode: true, ws: { server }, hmr: false, watch: null } });
  t.after(() => vite.close());
  const fixture = JSON.parse(await readFile('dev/reader-fixtures/vk-gallery.json'));
  const checkout = createHash('sha256').update(await realpath('.')).digest('hex');
  let fault;
  server.on('request', (req, res) => {
    if (fault && req.url === '/__fixtures/vk-gallery.json') {
      const body = structuredClone(fixture);
      if (fault === 'id') body.items[0].id = 9999;
      if (fault === 'content') body.items[0].title = 'Stale content';
      res.setHeader('X-Reader-Checkout', fault === 'checkout' ? 'other' : checkout);
      return res.end(JSON.stringify(body));
    }
    vite.middlewares(req, res);
  }).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  await mkdir('.verification', { recursive: true });
  const dir = await mkdtemp('.verification/capture-test-');
  t.diagnostic(dir);
  for (const [scenario, error] of [
    ['', null], ['id', /1004.*9999/], ['content', /content mismatch/], ['checkout', /checkout/],
  ]) {
    fault = scenario;
    const output = join(dir, scenario || 'control');
    const capture = promisify(execFile)(process.execPath, [
      '.agents/skills/verify-ui/scripts/capture.mjs', '--fixture', 'vk-gallery',
      '--base-url', `http://127.0.0.1:${server.address().port}`, '--output', output,
    ], { timeout: 90000 });
    if (error) await assert.rejects(capture, { code: 1 });
    else await capture;
    const report = JSON.parse(await readFile(join(output, 'report.json')));
    assert.equal(report.status, error ? 'failed' : 'captured');
    assert.equal(report.viewports.length, 3);
    for (const viewport of report.viewports) {
      if (error) assert.match(viewport.errors.join(' '), error);
      else assert.equal(viewport.diagnostics.renderedItemId, 1004);
    }
  }
});
