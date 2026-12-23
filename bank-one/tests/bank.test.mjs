import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { bank, indianDay, lookup } from '../records.js';
import { modelOptions, verifyStatement } from '../agent.js';
import { registerActions } from '../bridge/bridge-actions.js';
import { ActionRegistry } from '../runtime/actions.js';
import { browserMockCompletion } from '../runtime/llm.js';

const now = new Date('2026-12-19T18:30:00Z');
const previous = new Date('2026-12-19T18:29:59Z');
const desk = 'https://owed-desk.pages.dev';
const file = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const manifest = JSON.parse(file('agent-manifest.json'));
const scope = { base: 'https://bank.example', network: bank.network };
const selected = bank.sections.map(section => ({
  kind: section.kind, ref: Object.keys(section.samples)[0]
}));
const config = { url: 'https://model.example/v1', model: 'example-model', key: crypto.randomUUID() };
const funded = { ...manifest.llm_router, publisher_funded: true, mock: false, base_url: 'https://worker.example/v1' };

// The real Engine imports this site-owned same-origin module. Resolve just that
// asset locally and stub all fetches. No network access or real credentials.
globalThis.location = new URL(scope.base);
registerHooks({
  resolve(id, context, next) {
    if (id === scope.base + '/site-actions.js') {
      return { shortCircuit: true, url: new URL('../site-actions.js', import.meta.url).href };
    }
    return next(id, context);
  }
});

test('the fixture clock crosses midnight in India, even on a device in another zone', () => {
  assert.equal(indianDay(previous), '2026-12-19');
  assert.equal(indianDay(now), '2026-12-20');
  assert.equal(indianDay(new Date('2028-02-28T18:30:00Z')), '2028-02-29');
});

test('bank publication has a closed peer policy and public discovery files', () => {
  const network = JSON.parse(file(bank.network + '.network.json'));
  assert.equal(manifest.networks[0].name, bank.network);
  assert.equal(manifest.networks[0].front_man, bank.assistant);
  assert.equal(manifest.peer_policy.mode, 'closed');
  assert.deepEqual(manifest.allowed_peers, []);
  assert.deepEqual(manifest.actions.agentTools, bank.sections.map(s => s.action));
  const agent = network.tools.find(tool => tool.name === bank.assistant);
  assert.deepEqual(agent.allow, { to_upstream: { sly_data: bank.sections.map(s => s.kind + '_record') } });
  const headers = file('_headers');
  for (const path of ['agent-manifest.json', bank.network + '.network.json', 'links.json', 'agent-mcp.json',
    '.well-known/nsdeploy.json', '.well-known/nsdeploy-agent.json']) {
    assert.ok(JSON.parse(file(path)));
    assert.ok(headers.includes('/' + path + '\n  Access-Control-Allow-Origin: *'));
  }
  assert.equal((headers.match(/Access-Control-Allow-Origin/g) || []).length, 6);
  // The statement page may not be framed. The desk frames the bridge, so it must stay open.
  const rules = headers.split(/\r?\n(?=\/)/);
  const blocking = rules.filter(rule => /X-Frame-Options|frame-ancestors/.test(rule)).map(rule => rule.split(/\r?\n/)[0]);
  assert.deepEqual(blocking, ['/', '/index.html']);
});

for (const { kind, action, samples } of bank.sections) {
  test(action + ' accepts only the private reference and returns the matching record privately', async () => {
    const registry = new ActionRegistry();
    registerActions({ register: def => registry.register(scope, def) });
    const entry = [...registry.entries.values()].find(def => def.name === action);
    assert.equal(entry.effect, 'read');
    assert.equal(entry.availability, 'bridge');
    assert.deepEqual(entry.callerOrigins, [desk]);
    const input = kind + '_ref';
    const output = kind + '_record';
    assert.deepEqual(entry.slyData, { reads: [input], writes: [output] });
    const prepare = args => registry.prepare({ kind: 'action', action: entry.ref, arguments: args });
    assert.throws(() => prepare({ [input]: Object.keys(samples)[0] }), /Unexpected/);
    for (const ref of [...Object.keys(samples), undefined, 42, '__proto__', 'UNKNOWN', 'constructor']) {
      const plan = prepare({});
      plan[0].slyData = { [input]: ref, unrelated: 'unrelated' };
      const [receipt] = await registry.execute(plan, () => true, 'lookup');
      const found = Object.hasOwn(samples, ref);
      assert.equal(receipt.status, 'succeeded');
      assert.equal(receipt.result.found, found);
      assert.deepEqual(Object.keys(receipt.result).sort(), ['found', 'summary']);
      assert.equal(typeof receipt.result.summary, 'string');
      assert.ok(!JSON.stringify(receipt.result).includes(String(ref)));
      assert.deepEqual(receipt.slyData, found ? { [output]: lookup(kind, ref) } : undefined);
    }
  });
}

test('BYOK refuses credential-bearing URLs, our own origins, insecure routers and empty keys', () => {
  for (const url of [
    scope.base, desk, 'https://owed-bank-one.pages.dev', 'https://owed-bank-two.pages.dev',
    'https://bank.example./v1', desk + ':8443/v1', 'https://owed-bank-two.pages.dev./v1',
    'https://worker.example.:8443/v1',
    'https://user:pass@example.com', 'https://example.com?key=v', 'http://example.com', funded.base_url
  ]) assert.throws(() => modelOptions({ ...config, url }, funded));
  assert.throws(() => modelOptions({ ...config, key: ' ' }, funded));
  assert.throws(() => modelOptions({ ...config, model: ' ' }, funded));
});

function simulate(t, router, { rateLimited = false, skipActions = false } = {}) {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options = {}) => {
    const { origin, pathname } = new URL(url);
    const body = options.body && JSON.parse(options.body);
    const auth = new Headers(options.headers).get('authorization');
    calls.push({ url, auth, body });
    if (origin === scope.base) {
      if (pathname === '/agent-manifest.json') return Response.json({ ...manifest, llm_router: router });
      return new Response(file(pathname.slice(1)));
    }
    if (pathname === '/agent-manifest.json') return new Response(null, { status: 404 });
    if (rateLimited) return new Response('Over limit', { status: 429 });
    const reply = browserMockCompletion(body.messages, skipActions ? [] : body.tools);
    const delta = reply.toolCalls.length ? { tool_calls: reply.toolCalls } : { content: 'Success!' };
    const data = { model: body.model, choices: [{ delta, finish_reason: reply.finishReason }] };
    return new Response('data: ' + JSON.stringify(data) + '\n\ndata: [DONE]\n\n', {
      headers: { 'Content-Type': 'text/event-stream' }
    });
  });
  return calls;
}

for (const [name, router, provider] of [
  ['local scripted demo', manifest.llm_router, null],
  ['publisher-funded default', funded, null],
  ['own model on a funded site', funded, config],
  ['own model on a scripted site', manifest.llm_router, config]
]) {
  test(name + ' verifies both reads without leaking private values', async t => {
    const calls = simulate(t, router);
    assert.deepEqual(await verifyStatement(selected, provider, router), { success: true });
    const completions = calls.filter(call => call.body);
    assert.equal(completions.length, !provider && router.mock ? 0 : 3);
    for (const { url, auth, body } of calls) {
      assert.equal(auth, provider && body ? 'Bearer ' + config.key : null);
      assert.ok(!JSON.stringify([url, body]).includes(config.key));
      assert.doesNotMatch(JSON.stringify([url, body]), /(?:PAY|LOAN|CARD|CR)-\d{4}|\d{4}-\d\d-\d\d|compensation_paid_inr|debited_on|filed_on|papers_lost_or_damaged|outstanding_inr|Asha Rao/);
      if (!body) continue;
      assert.equal(url, (provider?.url || router.base_url) + '/chat/completions');
      assert.equal(body.model, provider?.model || '@cf/openai/gpt-oss-20b');
      assert.equal(body.stream, true);
    }
  });
}

test('a cancelled lookup cannot send provider requests or verify a stale selection', async t => {
  const calls = simulate(t, funded);
  const check = new AbortController();
  const pending = verifyStatement(selected, config, funded, check.signal);
  check.abort();
  assert.equal((await pending).success, false);
  assert.ok(calls.every(call => !call.body && !call.auth));
});

test('a confident model response with no reads cannot verify a statement', async t => {
  simulate(t, funded, { skipActions: true });
  assert.equal((await verifyStatement(selected, null, funded)).success, false);
});

test('missing selection cannot produce a full match', async t => {
  simulate(t, manifest.llm_router);
  assert.equal((await verifyStatement(selected.slice(1), null, manifest.llm_router)).success, false);
});

test('a funded 429 produces a safe quota message', async t => {
  simulate(t, funded, { rateLimited: true });
  assert.deepEqual(await verifyStatement(selected, null, funded), { success: false, limited: true });
});

test('payment and card fixtures agree with the 20 December plan', () => {
  const payment = {
    kind: 'upi_shop', amount_inr: 1200, debited_on: '2026-12-11',
    reversed_on: null, compensation_paid_inr: 0
  };
  assert.deepEqual(lookup('payment', 'PAY-1001', now), payment);
  assert.deepEqual(lookup('payment', 'PAY-1002', now), { ...payment, reversed_on: '2026-12-18' });
  assert.deepEqual(lookup('payment', 'PAY-1003', now), { ...payment, compensation_paid_inr: 100 });
  assert.deepEqual(lookup('payment', 'PAY-1004', now), {
    ...payment, kind: 'upi_person', amount_inr: 600, debited_on: '2026-12-18'
  });
  assert.deepEqual(lookup('card', 'CARD-2001', now), {
    closure_requested_on: '2026-11-20', dues_cleared_on: '2026-11-20',
    closed_on: null, outstanding_inr: 0, compensation_paid_inr: 0
  });
  assert.equal(lookup('payment', 'LOAN-3001', now), null);
});
