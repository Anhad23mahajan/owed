import test from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT, SITES, settings, snapshot, stage, transform } from '../proxy/stage.mjs';
import { handlerFor } from '../scripts/dev.mjs';

const proxy = 'https://owed-proxy.sample-team.workers.dev/v1';
const local = settings({local: true});
const networks = ['owed_desk', 'demo_bank_one', 'demo_bank_two'];

function call(handler, host, url, method = 'GET') {
  // Exercise the real HTTP handler without binding ports or needing network access.
  return new Promise((resolve, reject) => {
    const response = {
      writeHead(status, headers) { this.status = status; this.headers = headers; },
      end(body) { resolve({ status: this.status, headers: this.headers, body }); }
    };
    handler({headers: {host}, url, method}, response).catch(reject);
  });
}

test('IPv4-only checks keep three separate origins on checker-supported loopback names', async () => {
  const config = settings({ local: true, ipv4: true });
  const [desk, first, second] = config.origins;
  assert.deepEqual(config.origins, ['http://127.0.0.1:8080', 'http://localhost:8081', 'http://localhost:8083']);
  assert.equal(new Set(config.origins).size, 3);
  const serveDesk = await handlerFor('owed', config);
  const serveBank = await handlerFor('bank-two', config);
  const manifest = await call(serveDesk, new URL(desk).host, '/agent-manifest.json');
  assert.equal(manifest.status, 200);
  assert.deepEqual(JSON.parse(manifest.body).allowed_peers.toSorted(), [first, second]);
  const bridge = await call(serveBank, new URL(second).host, '/bridge/bridge-actions.js');
  assert.equal(bridge.status, 200);
  assert.ok(bridge.body.includes(desk));
  assert.equal((await call(serveBank, new URL(first).host, '/')).status, 403);
});

test('separate loopback hosts and closed partner allowlists survive local rewriting', async () => {
  assert.deepEqual(local.origins, ['http://127.0.0.1:8080', 'http://localhost:8081', 'http://[::1]:8083']);
  for (const [i, site] of SITES.entries()) {
    const files = await snapshot(ROOT, site, local);
    const manifest = JSON.parse(files.get('agent-manifest.json'));
    assert.equal(manifest.llm_router.mock, true);
    assert.equal(manifest.peer_policy.mode, 'closed');
    if (site === 'owed') {
      assert.deepEqual(manifest.allowed_peers.toSorted(), local.origins.slice(1).sort());
      for (const target of ['owed_desk.hocon','owed_desk.network.json','case-protocol.js']) {
        for (const origin of local.origins.slice(1)) assert.ok(files.get(target).includes(origin), target);
      }
    } else {
      assert.ok(files.get('bridge/bridge-actions.js').includes(local.origins[0]));
      assert.ok(files.get('index.html').includes(local.origins[0]));
    }
    assert.deepEqual(files.get('runtime/engine.js'), await readFile(join(ROOT, site, 'runtime/engine.js')));
    assert.equal(manifest.networks[0].name, networks[i]);
  }
});

test('dev serves public CORS metadata, frameable bridges, sandbox CSP and no private paths', async () => {
  for (const [i, site] of SITES.entries()) {
    const handler = await handlerFor(site, local);
    const get = (url, method) => call(handler, new URL(local.origins[i]).host, url, method);
    for (const file of ['agent-manifest.json', 'links.json', 'agent-mcp.json', '.well-known/nsdeploy.json',
                        '.well-known/nsdeploy-agent.json', networks[i] + '.network.json']) {
      const res = await get('/' + file + '?test');
      assert.equal(res.status, 200);
      assert.equal(res.headers['Access-Control-Allow-Origin'], '*');
      assert.doesNotThrow(() => JSON.parse(res.body));
    }
    for (const file of ['/', '/bridge/action-bridge.html', '/site-actions.js']) {
      const res = await get(file);
      assert.equal(res.status, 200);
      assert.equal(res.headers['Access-Control-Allow-Origin'], undefined);
      // The page itself cannot be framed; the desk must still be able to frame the bridge.
      assert.equal(res.headers['X-Frame-Options'], file === '/' ? 'DENY' : undefined);
      assert.equal(res.headers['Cache-Control'], 'no-store');
    }
    const csp = (await get('/runtime/sandbox-worker.js')).headers['Content-Security-Policy'];
    assert.equal(csp, "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'");
    assert.equal((await get('/runtime/engine.js', 'HEAD')).body, undefined);
    assert.equal((await get('/', 'POST')).status, 405);
    assert.equal((await call(handler, 'other.invalid', '/')).status, 403);
    for (const url of ['/_headers', '/.env', '/../proxy/config.mjs', '/%2e%2e/%2eenv', '/tests/example.test.mjs']) {
      assert.equal((await get(url)).status, 404);
    }
  }
});

test('local Worker configuration updates routing and bank CSP without modifying source', async () => {
  const config = settings({local: true, proxy: 'http://127.0.0.1:8787/v1'});
  const files = await snapshot(ROOT, 'bank-one', config);
  assert.ok(files.get('index.html').includes('http://127.0.0.1:8787'));
  const {llm_router: router} = JSON.parse(files.get('agent-manifest.json'));
  assert.equal(router.base_url, config.proxy);
  assert.equal(router.publisher_funded, true);
  assert.equal(router.mock, false);
  assert.equal(JSON.parse(await readFile(join(ROOT, 'bank-one/agent-manifest.json'))).llm_router.mock, true);
});

test('unsafe or ambiguous deployment settings stop before writing anything', async () => {
  for (const bad of ['', 'http://127.0.0.1:8787/v1', 'https://example.com/v1', proxy + '?token=example',
                     proxy + '#hash', proxy.replace('https://', 'https://person@')]) {
    assert.throws(() => settings({proxy: bad}), /OWED_PROXY_URL/);
  }
  assert.throws(() => settings({proxy, local: true}), /OWED_PROXY_URL/);
  assert.throws(() => settings({proxy, offline: true}), /OWED_PROXY_URL/);
  assert.throws(() => settings({proxy, origins: Array(3).fill('https://same.pages.dev')}), /distinct/);
  const source = JSON.parse(await readFile(join(ROOT, 'bank-one/agent-manifest.json')));
  source.llm_router.byok_router = proxy + '/other';
  assert.throws(() => transform('agent-manifest.json', JSON.stringify(source), settings({proxy})), /BYOK/);
});

test('fresh Cloudflare build includes only bank sites by default and never bundles Worker files', async t => {
  const temp = await mkdtemp(join(tmpdir(), 'owed-build-'));
  t.after(() => rm(temp, {recursive: true, force: true}));
  for (const site of SITES) await cp(join(ROOT, site), join(temp, site), {recursive: true});
  await writeFile(join(temp, 'bank-one/.dev.vars'), 'excluded');
  const config = settings({proxy, origins: ['https://sample-desk.pages.dev', 'https://sample-one.pages.dev', 'https://sample-two.pages.dev']});
  const output = join(temp, 'build');
  assert.deepEqual(await stage(temp, config), ['bank-one', 'bank-two']);
  assert.deepEqual((await readdir(output)).sort(), ['.gitignore', 'bank-one', 'bank-two']);
  const bankFiles = await readdir(join(output, 'bank-one'));
  assert.ok(!bankFiles.some(name => ['.dev.vars', 'proxy', 'tests', 'node_modules', '.env'].includes(name)));
  assert.ok((await readFile(join(output, 'bank-one/bridge/bridge-actions.js'))).includes(config.origins[0]));
  await stage(temp, config, true);
  for (const site of SITES) {
    const manifest = JSON.parse(await readFile(join(output, site, 'agent-manifest.json')));
    assert.equal(manifest.llm_router.publisher_funded, true);
    assert.equal(manifest.llm_router.mock, false);
    assert.equal(manifest.llm_router.base_url, proxy);
    assert.equal(manifest.deployment.browser_mock, false);
    assert.notEqual(new URL(manifest.llm_router.byok_router).origin, new URL(proxy).origin);
    if (site === 'owed') assert.deepEqual(manifest.allowed_peers.toSorted(), config.origins.slice(1).sort());
  }
  await writeFile(join(output, '.gitignore'), 'Unrelated folder');
  await assert.rejects(stage(temp, settings({offline: true})), /already exists/);
});
