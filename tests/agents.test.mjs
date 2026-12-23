// The real challenge engine, dispatcher, manifests, callbacks and action
// definitions run here. Only the network, frame transport and model are fakes.
// Separate browser tests are needed for iframe sandboxing and CORS.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { ActionBridgeClient } from '../owed/runtime/action-transport.js';
import { Engine } from '../owed/runtime/engine.js';
import { browserMockCompletion } from '../owed/runtime/llm.js';
import { registerActions as registerOne } from '../bank-one/bridge/bridge-actions.js';
import { registerActions as registerTwo } from '../bank-two/bridge/bridge-actions.js';
import { indianDay, lookup as one } from '../bank-one/records.js';
import { lookup as two } from '../bank-two/records.js';
import { calculate } from '../owed/rules.js';
import { fromBank } from '../owed/evidence.js';
import { queryBanks, readStory } from '../owed/case-runner.js';
import { handle } from '../proxy/worker.mjs';

const desk = 'https://owed-desk.pages.dev';
const first = 'https://owed-bank-one.pages.dev';
const second = 'https://owed-bank-two.pages.dev';
const origin = { one: first, two: second };
const sites = { [desk]: 'owed', [first]: 'bank-one', [second]: 'bank-two' };
const defaults = { payment_ref: 'PAY-1001', loan_ref: 'LOAN-3001' };
const all = { ...defaults, card_ref: 'CARD-2001', report_ref: 'CR-4001' };
const byok = { baseUrl: 'https://provider.example/v1', apiKey: crypto.randomUUID(), model: 'test-model' };
const proxy = 'https://worker.example/v1';
const google = 'https://generativelanguage.googleapis.com/v1beta/openai';
const fixtureToken = crypto.randomUUID();
const privateText = /(?:PAY|LOAN|CARD|CR)-\d{4}|\d{4}-\d\d-\d\d|compensation_paid_inr|debited_on|amount_inr|filed_on|repaid_on|dues_cleared_on|closure_requested_on|papers_lost_or_damaged|upi_shop|upi_person/;
const actionRef = {
  get_payment_status: 'payment_ref', get_card_status: 'card_ref',
  get_loan_papers_status: 'loan_ref', get_credit_complaint_status: 'report_ref'
};
const bankActions = {};
for (const [url, register] of [[first, registerOne], [second, registerTwo]]) {
  bankActions[url] = new Map();
  register({ register: action => bankActions[url].set(action.name, action) });
}

function localAsset(url) {
  const { origin, pathname } = new URL(url);
  assert.ok(Object.hasOwn(sites, origin), 'Unexpected offline URL');
  return new URL('../' + sites[origin] + pathname, import.meta.url);
}
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('https:')) return { shortCircuit: true, url: localAsset(specifier).href };
    return next(specifier, context);
  }
});
globalThis.location = new URL(desk);
let state;

function stream(body) {
  // Exercise the full streaming code path, including split function arguments.
  let calls = browserMockCompletion(body.messages, body.tools).toolCalls;
  let content = calls.length ? '' : 'Checks complete.';
  if (calls.length && state.slip) ({ calls, content } = state.slip(calls[0]));
  const packet = (delta, finish_reason = null) =>
    'data: ' + JSON.stringify({ model: body.model, choices: [{ delta, finish_reason }] }) + '\n\n';
  let text = content ? packet({ content }) : '';
  calls.forEach(({ id, function: { name, arguments: args } }, index) => {
    text += packet({ tool_calls: [{ index, id, type: 'function', function: { name, arguments: args[0] } }] })
          + packet({ tool_calls: [{ index, function: { arguments: args.slice(1) } }] });
  });
  text += packet({}, calls.length ? 'tool_calls' : 'stop');
  return new Response(text + 'data: [DONE]\n\n', { headers: { 'content-type': 'text/event-stream' } });
}

async function offlineFetch(url, options = {}) {
  const site = new URL(url).origin;
  const auth = new Headers(options.headers).get('authorization');
  if ([byok.baseUrl, proxy, google].some(base => url === base + '/chat/completions')) {
    const body = JSON.parse(options.body);
    state.modelCalls.push({ url, auth, body });
    if (state.stalled) {
      return new Promise((_, reject) => {
        options.signal.throwIfAborted();
        options.signal.addEventListener('abort', () => reject(options.signal.reason), { once: true });
      });
    }
    if (state.providerError) {
      return new Response(JSON.stringify({ error: { message: 'Simulated refusal ' + byok.apiKey } }), { status: state.providerError });
    }
    if (state.stopBeforeCalculation && body.tools?.some(tool => tool.function.name === 'website_calculate_owed')) {
      return new Response(JSON.stringify({ error: { message: 'Simulated provider echo ' + byok.apiKey } }), { status: 400 });
    }
    if (state.html) return new Response('<!doctype html><title>Not a model</title>', { headers: { 'content-type': 'text/html' } });
    if (url.startsWith(byok.baseUrl) || url.startsWith(google)) return stream(body);
    // Exercise the real Worker including its request validation and token
    // handling. Stub only the quota store and the upstream Cloudflare API.
    const request = new Request(url, {
      ...options, headers: { ...options.headers, Origin: desk, 'CF-Connecting-IP': '192.0.2.1' }
    });
    const env = {
      AI_ACCOUNT_ID: 'a'.repeat(32), AI_TOKEN: fixtureToken, IP_HASH_KEY: crypto.randomUUID(),
      QUOTA: { getByName: () => ({ reserve: () => state.rateLimit ? { denied: 'day' } : { allowed: true } }) }
    };
    return handle(request, env, (target, init) => {
      const forwarded = JSON.parse(init.body);
      state.forwarded.push({ target, auth: new Headers(init.headers).get('authorization'), body: forwarded });
      return stream(forwarded);
    });
  }
  state.assets.push({ url, auth, consented: state.consent.has(site), body: options.body });
  if (state.pauseAsset?.url === new URL(url).href) {
    state.pauseAsset.started.resolve();
    await state.pauseAsset.release.promise;
  }
  if (['https://provider.example/agent-manifest.json', 'https://worker.example/agent-manifest.json',
    'https://generativelanguage.googleapis.com/agent-manifest.json'].includes(url)) {
    return new Response(null, { status: 404 });
  }
  if (site === state.down) return new Response('Unavailable', { status: 503 });
  let value = readFileSync(localAsset(url), 'utf8');
  if (state.foreignHocon && url === state.foreignHocon + '/agent-manifest.json') {
    const manifest = JSON.parse(value);
    manifest.networks[0].hocon = 'https://elsewhere.example/net.json';
    value = JSON.stringify(manifest);
  }
  if (url === desk + '/agent-manifest.json' && state.funded) {
    const manifest = JSON.parse(value);
    manifest.llm_router = { ...manifest.llm_router, mock: false, publisher_funded: true, base_url: proxy };
    value = JSON.stringify(manifest);
  }
  return new Response(value);
}

beforeEach(t => {
  state = { assets: [], bridges: [], peers: [], modelCalls: [], forwarded: [], consent: new Set(), events: [], asks: [], calculations: [] };
  t.mock.method(globalThis, 'fetch', offlineFetch);
  // Record exactly what crosses into each partner's network before the action
  // registry narrows its view further to the one key allowed by that action.
  const resolve = Engine.prototype.resolveRemote;
  const seen = new WeakSet();
  t.mock.method(Engine.prototype, 'resolveRemote', async function (...args) {
    const peer = await resolve.apply(this, args);
    if (!seen.has(peer)) {
      const invoke = peer.invoke;
      peer.invoke = function (request, ...rest) {
        state.peers.push({ bank: new URL(peer.base).origin, request: structuredClone(request) });
        return invoke.call(this, request, ...rest);
      };
      seen.add(peer);
    }
    return peer;
  });
  t.mock.method(ActionBridgeClient.prototype, 'connect', async function () {
    state.bridges.push({ url: this.url, consented: state.consent.has(new URL(this.url).origin) });
  });
  t.mock.method(ActionBridgeClient.prototype, 'request', async function (type, data = {}) {
    const bank = new URL(this.url).origin;
    const actions = bankActions[bank];
    if (type === 'catalog') {
      return [...actions.values()].filter(a => a.callerOrigins.includes(location.origin))
        .map(({ name, description, inputSchema, effect, availability, slyData }) =>
          ({ name, description, inputSchema, effect, availability, slyData }));
    }
    state.bridges.push({ url: this.url, type, data: structuredClone(data), consented: state.consent.has(bank) });
    if (state.broken === bank) throw new Error('Action bridge unavailable.');
    const answer = await actions.get(data.name).execute(data.args, {
      slyData: structuredClone(data.slyData), callerOrigin: desk, requestId: data.requestId
    });
    if (state.corrupt && answer.sly_data?.payment_record) answer.sly_data.payment_record.debited_on = '2026-02-30';
    if (state.extraFields && answer.sly_data?.payment_record) {
      answer.summary = 'Private sample PAY-1001';
      answer.sly_data.loan_record = two('loan', 'LOAN-3001');
    }
    return structuredClone(answer);
  });
});

// Run boundary checks outside the engine. Runtime errors can be caught and
// translated to visitor-facing status messages, including thrown assertions.
afterEach(() => {
  const noPrivateText = value => {
    const text = JSON.stringify(value);
    assert.doesNotMatch(text, privateText);
    assert.ok(!text.includes(byok.apiKey), 'An API key escaped its provider header');
    assert.ok(!text.includes(fixtureToken), 'A Worker token escaped its upstream header');
  };
  noPrivateText([state.events, state.asks, state.assets]);
  for (const { url, auth, consented } of state.assets) {
    assert.equal(auth, null);
    const site = new URL(url).origin;
    if ([first, second].includes(site)) assert.equal(consented, true, 'Partner fetched before consent');
  }
  for (const { url, auth, body } of state.modelCalls) {
    // A story is the visitor's own words, so it may hold dates. It never holds a key.
    if (state.story) assert.ok(!JSON.stringify(body).includes(byok.apiKey));
    else noPrivateText(body);
    assert.equal(body.stream, true);
    assert.equal(auth, url.startsWith(proxy) ? null : 'Bearer ' + byok.apiKey);
    assert.equal(body.model, url.startsWith(proxy) ? '@cf/openai/gpt-oss-20b' : byok.model);
  }
  for (const { target, auth, body } of state.forwarded) {
    noPrivateText(body);
    assert.equal(new URL(target).origin, 'https://api.cloudflare.com');
    assert.equal(auth, 'Bearer ' + fixtureToken);
    assert.equal(body.max_tokens, 768);
  }
  for (const { bank, request } of state.peers) {
    const allowed = bank === first ? ['payment_ref', 'card_ref'] : ['loan_ref', 'report_ref'];
    const expected = Object.fromEntries(Object.entries(state.refs).filter(([key]) => allowed.includes(key)));
    assert.deepEqual(request.sly_data, expected);
    noPrivateText(request.user_message);
  }
  for (const { url, consented, type, data } of state.bridges) {
    assert.equal(consented, true, 'Partner bridge opened before consent');
    assert.equal(url, new URL(url).origin + '/bridge/action-bridge.html');
    if (!type) continue;
    assert.equal(type, 'execute');
    assert.deepEqual(data.args, {});
    const ref = actionRef[data.name];
    assert.ok(ref);
    assert.ok(Object.hasOwn(state.refs, ref), 'Unselected action called');
    assert.deepEqual(data.slyData, { [ref]: state.refs[ref] });
    assert.ok(!JSON.stringify(data).includes(byok.apiKey));
  }
});

async function run({ refs = defaults, decision = () => true, ...options } = {}) {
  state.refs = refs;
  return queryBanks({
    refs, onEvent: event => state.events.push(event),
    consent: async info => {
      state.asks.push(info);
      const choice = await decision(info);
      if (choice === true) state.consent.add(info.origin);
      return choice;
    },
    calculate: records => {
      state.calculations.push(structuredClone(records));
      return 'Reviewed ' + Object.keys(records).length + ' case(s).';
    },
    ...options
  });
}

test('Two separate consents and real actions produce the ₹50,400 sample', async () => {
  const result = await run();
  assert.deepEqual(state.asks.map(a => [a.origin, a.bank, a.cases]), [
    [first, 'one', ['payment']], [second, 'two', ['loan']]
  ]);
  assert.deepEqual(result.statuses, { payment: 'found', loan: 'found' });
  assert.deepEqual(result.records, {
    payment_record: one('payment', defaults.payment_ref), loan_record: two('loan', defaults.loan_ref)
  });
  assert.deepEqual(state.calculations, [result.records]);
  assert.deepEqual(state.peers.map(p => p.bank), [first, second]);
  const amounts = fromBank(result.records, defaults).map(record => calculate(record, indianDay()).outstanding);
  assert.deepEqual(amounts, [400, 50000]);
  assert.equal(amounts.reduce((sum, value) => sum + value, 0), 50400);
  assert.equal(state.modelCalls.length, 0, 'Local mode must work without any model service');
});

test('A bank cannot make the desk fetch its network file from another host', async () => {
  state.foreignHocon = first;
  const result = await run();
  assert.deepEqual(result.statuses, { payment: 'unavailable', loan: 'found' });
  assert.ok(!state.assets.some(a => new URL(a.url).hostname === 'elsewhere.example'));
});

test('All four reads stay scoped to their own bank and individual action', async () => {
  const result = await run({ refs: all });
  assert.deepEqual(result.records, {
    payment_record: one('payment', all.payment_ref), card_record: one('card', all.card_ref),
    loan_record: two('loan', all.loan_ref), report_record: two('report', all.report_ref)
  });
  assert.deepEqual(state.calculations, [result.records]);
  assert.deepEqual(state.peers.map(p => p.bank), [first, second]);
  assert.deepEqual(state.bridges.filter(b => b.type).map(b => b.data.name).sort(), Object.keys(actionRef).sort());
  const outcomes = Object.fromEntries(fromBank(result.records, all).map(record => [
    record.type, calculate(record, indianDay())
  ]));
  assert.equal(outcomes.report.outstanding, 1500);
  assert.match(outcomes.card.reason, /estimate/i);
  assert.equal(outcomes.card.outstanding, outcomes.card.daysLate * 500);
});

for (const [key, ref, expected] of [
  ['payment_ref', 'PAY-1002', 200], ['payment_ref', 'PAY-1003', 300],
  ['payment_ref', 'PAY-1004', 100], ['loan_ref', 'LOAN-3002', 0], ['loan_ref', 'LOAN-3003', null]
]) {
  test('The private record for ' + ref + ' yields ' + (expected === null ? 'an unconfirmed delay' : '₹' + expected), async () => {
    const refs = { [key]: ref };
    const result = await run({ refs });
    const records = fromBank(result.records, refs);
    assert.equal(records.length, 1);
    assert.equal(calculate(records[0], indianDay()).outstanding, expected);
  });
}

for (const [bank, refs] of [['one', { payment_ref: 'PAY-1001' }], ['two', { report_ref: 'CR-4001' }]]) {
  test('Only requested Bank ' + bank + ' is contacted', async () => {
    const result = await run({ refs });
    assert.deepEqual(state.asks.map(a => a.origin), [origin[bank]]);
    assert.deepEqual(state.peers.map(p => p.bank), [origin[bank]]);
    assert.deepEqual(Object.values(result.statuses), ['found']);
    assert.equal(Object.keys(result.records).length, 1);
  });
}

for (const denied of ['one', 'two']) {
  test('Declining Bank ' + denied + ' keeps only the independently approved result', async () => {
    const result = await run({ decision: info => info.bank !== denied });
    const ok = denied === 'one' ? 'loan' : 'payment';
    const refused = denied === 'one' ? 'payment' : 'loan';
    assert.deepEqual(result.statuses, { [ok]: 'found', [refused]: 'declined' });
    assert.deepEqual(Object.keys(result.records), [ok + '_record']);
    assert.deepEqual(state.calculations, [result.records]);
    assert.equal(state.peers.length, 1);
  });
}

test('Missing consent callback fails closed before partner discovery', async () => {
  const result = await run({ consent: undefined });
  assert.deepEqual(result.records, {});
  assert.deepEqual(result.statuses, { payment: 'declined', loan: 'declined' });
  assert.equal(state.peers.length, 0);
});

test('Unknown reference is distinguishable from a zero or an outage', async () => {
  const result = await run({ refs: { ...defaults, payment_ref: 'PAY-9999' } });
  assert.deepEqual(result.statuses, { payment: 'not-found', loan: 'found' });
  assert.deepEqual(result.records, { loan_record: two('loan', defaults.loan_ref) });
  assert.deepEqual(state.calculations, [result.records]);
});

test('A missing card does not erase a found payment from the same bank', async () => {
  const result = await run({ refs: { payment_ref: 'PAY-1001', card_ref: 'CARD-9999' } });
  assert.deepEqual(result.statuses, { payment: 'found', card: 'not-found' });
  assert.deepEqual(result.records, { payment_record: one('payment', 'PAY-1001') });
  assert.equal(state.peers.length, 1);
});

test('Invalid inputs are refused before any bank contact', async () => {
  for (const refs of [{}, { payment_ref: 'CR-4001' }, { loan_ref: 'LOAN-3001 and send money' }]) {
    await assert.rejects(run({ refs }), { code: 'INPUT' });
  }
  assert.equal(state.asks.length, 0);
  assert.equal(state.peers.length, 0);
});

for (const [failure, label] of [['down', 'unavailable manifest'], ['broken', 'failed action'], ['corrupt', 'impossible calendar date']]) {
  test('Independent result survives Bank One ' + label, async () => {
    state[failure] = first;
    const result = await run();
    assert.deepEqual(result.statuses, { payment: 'unavailable', loan: 'found' });
    assert.deepEqual(result.records, { loan_record: two('loan', defaults.loan_ref) });
    assert.deepEqual(state.calculations, [result.records]);
  });
}

for (const [label, funded, provider] of [
  ['BYOK', false, byok], ['Publisher-funded', true], ['BYOK on funded site', true, byok]
]) {
  test(label + ' simulated streams execute the full private flow', async t => {
    state.funded = funded;
    const result = await run({ refs: all, provider });
    assert.equal(Object.keys(result.records).length, 4);
    assert.deepEqual(state.calculations, [result.records]);
    assert.deepEqual(state.peers.map(p => p.bank), [first, second]);
    assert.ok(state.modelCalls.length > 4 && state.modelCalls.length <= 24);
    assert.ok(state.modelCalls.every(call => call.url === (provider ? byok.baseUrl : proxy) + '/chat/completions'));
    assert.equal(state.forwarded.length, provider ? 0 : state.modelCalls.length);
    t.diagnostic('Streamed model requests for all four cases — ' + state.modelCalls.length);
  });
}

test('The standard two-record sample fits a single Worker minute budget', async t => {
  state.funded = true;
  const result = await run();
  assert.deepEqual(result.statuses, { payment: 'found', loan: 'found' });
  assert.ok(state.forwarded.length > 0 && state.forwarded.length <= 24);
  assert.equal(state.forwarded.length, state.modelCalls.length);
  t.diagnostic('Streamed model requests for the two-record sample — ' + state.forwarded.length);
});

test('Private keys cannot target Owed, a bank or a plaintext router', async () => {
  for (const baseUrl of [desk, first, second, 'http://provider.example/v1']) {
    await assert.rejects(run({ provider: { ...byok, baseUrl } }), { code: 'PROVIDER' });
  }
  assert.equal(state.modelCalls.length, 0);
  assert.equal(state.peers.length, 0);
});

test('The funded Worker cannot receive a visitor key even through another path', async () => {
  state.funded = true;
  for (const baseUrl of [proxy, 'https://worker.example/other']) {
    await assert.rejects(run({ provider: { ...byok, baseUrl } }), { code: 'PROVIDER' });
  }
  assert.equal(state.modelCalls.length, 0);
  assert.equal(state.peers.length, 0);
});

test('Private details in a malformed receipt cannot reach a model or add a different bank’s record', async () => {
  state.extraFields = true;
  const result = await run({ refs: { payment_ref: 'PAY-1001' }, provider: byok });
  assert.deepEqual(result.records, { payment_record: one('payment', 'PAY-1001') });
  assert.ok(state.modelCalls.length > 0);
});

test('An explicitly requested draft is prepared once and its text never enters a model request', async () => {
  let drafts = 0;
  const result = await run({ provider: byok, draftComplaint: records => {
    drafts++;
    assert.deepEqual(records, state.calculations[0]);
    return 'Dear Demo Bank One, about my sample case PAY-1001...';
  } });
  assert.equal(drafts, 1);
  assert.equal(result.draftText, 'Dear Demo Bank One, about my sample case PAY-1001...');
  assert.ok(state.modelCalls.length > 0);
});

test('A funded-model quota refusal does not fall back to invented records', async () => {
  state.funded = state.rateLimit = true;
  const result = await run();
  assert.deepEqual(result.records, {});
  assert.deepEqual(result.statuses, { payment: 'unavailable', loan: 'unavailable' });
  assert.deepEqual(result.errors, { payment: 'LIMIT', loan: 'LIMIT' });
  assert.equal(state.forwarded.length, 0);
  assert.equal(state.peers.length, 0);
});

test('A stalled provider returns a safe timeout without consulting banks', async () => {
  state.stalled = true;
  const result = await run({ provider: byok, timeoutMs: 100 });
  assert.deepEqual(result.errors, { payment: 'TIMEOUT', loan: 'TIMEOUT' });
  assert.deepEqual(result.records, {});
  assert.equal(state.calculations.length, 0);
  assert.equal(state.peers.length, 0);
});

test('Losing a model after the reads preserves only accepted results and suppresses provider diagnostics', async () => {
  state.stopBeforeCalculation = true;
  const result = await run({ provider: byok });
  assert.deepEqual(result.records, {
    payment_record: one('payment', defaults.payment_ref), loan_record: two('loan', defaults.loan_ref)
  });
  assert.deepEqual(state.calculations, [result.records]);
  assert.ok(!JSON.stringify(result).includes(byok.apiKey));
});

// Slips a real model can make. None may stop the check or reach a bank.
const slips = {
  'answers in words without using a tool': () => ({ calls: [], content: 'Sure, I will check that for you.' }),
  'adds an argument of its own': call => ({ content: '', calls: [{ ...call, function: { ...call.function,
    arguments: JSON.stringify({ ...JSON.parse(call.function.arguments), note: 'hi' }) } }] }),
  'calls two tools at once': call => ({ content: '', calls: [call,
    { id: 'call_extra', type: 'function', function: { name: 'website_draft_complaint', arguments: '{}' } }] }),
  'calls a tool it was not given': () => ({ content: '', calls:
    [{ id: 'call_wrong', type: 'function', function: { name: 'transfer_money', arguments: '{"amount":1}' } }] })
};
for (const [label, slip] of Object.entries(slips)) {
  test('A model that ' + label + ' cannot derail the check', async () => {
    state.slip = slip;
    const result = await run({ refs: all, provider: byok });
    assert.deepEqual(result.statuses, { payment: 'found', card: 'found', loan: 'found', report: 'found' });
    assert.deepEqual(state.calculations, [result.records]);
    assert.deepEqual(state.asks.map(a => a.bank), ['one', 'two']);
    assert.equal(result.draftText, undefined);
  });
}

test('Nothing a model says is returned to the page', async () => {
  const result = await run({provider:byok});
  assert.ok(state.modelCalls.length > 0);
  assert.ok(!JSON.stringify(result).includes('Checks complete.'));
});

for (const status of [401, 404, 429, 500]) {
  test('A provider error ' + status + ' is reported with its number', async () => {
    state.providerError = status;
    const result = await run({ provider: byok });
    assert.equal(result.httpStatus, status);
    const code = status === 429 ? 'LIMIT' : 'PROVIDER';
    assert.deepEqual(result.errors, { payment: code, loan: code });
    assert.deepEqual(result.records, {});
    assert.equal(state.peers.length, 0);
  });
}

test('Stopping before a bank answers contacts no bank and adds nothing', async () => {
  state.stalled = true;
  const stop = new AbortController();
  setTimeout(() => stop.abort(), 50);
  const result = await run({ provider: byok, signal: stop.signal });
  assert.deepEqual(result.errors, { payment: 'CANCELLED', loan: 'CANCELLED' });
  assert.deepEqual(result.records, {});
  assert.equal(state.peers.length, 0);
});

test('Stopping while a bank is asking keeps earlier records and declines nothing', async () => {
  const stop = new AbortController();
  const result = await run({ signal: stop.signal, decision: info => {
    if (info.bank === 'one') return true;
    stop.abort();
    return false;
  } });
  assert.deepEqual(result.statuses, { payment: 'found', loan: 'unavailable' });
  assert.equal(result.errors.loan, 'CANCELLED');
  assert.deepEqual(Object.keys(result.records), ['payment_record']);
  assert.deepEqual(state.peers.map(p => p.bank), [first]);
});

for (const path of ['/agent-manifest.json', '/demo_bank_one.network.json', '/links.json']) {
  test('Stop during ' + path + ' prevents follow-up partner requests', async () => {
    const stop = new AbortController();
    const paused = state.pauseAsset = {
      url: first + path, started: Promise.withResolvers(), release: Promise.withResolvers()
    };
    const check = run({ refs: { payment_ref: defaults.payment_ref }, signal: stop.signal });
    await Promise.race([paused.started.promise, check.then(() => assert.fail('Expected the partner asset to load'))]);
    stop.abort();
    assert.equal((await check).errors.payment, 'CANCELLED');
    const count = state.assets.length;
    paused.release.resolve();
    await new Promise(done => setImmediate(done));
    assert.equal(state.assets.length, count);
    assert.deepEqual(state.bridges, []);
    assert.deepEqual(state.calculations, []);
  });
}

test('partner origin checks apply to the manifest actually loaded', async () => {
  await run();
  for (const bank of [first, second]) {
    assert.equal(state.assets.filter(asset => asset.url === bank + '/agent-manifest.json').length, 1);
  }
});

test('The activity events name models and tools without any record details', async () => {
  await run({ provider: byok });
  const seen = type => state.events.filter(e => e.type === type);
  assert.ok(seen('model').every(e => e.model === byok.model && e.agent));
  assert.ok(seen('tool').some(e => e.tool === 'website_calculate_owed'));
  assert.deepEqual([...new Set(seen('fetch').map(e => e.host))].sort(), [new URL(first).host, new URL(second).host].sort());
});

const suggest = cases => () => ({ content: '', calls: [{ id: 'call_story', type: 'function',
  function: { name: 'website_suggest_cases', arguments: JSON.stringify({ cases }) } }] });
const story = 'My UPI payment to a shop failed on 8 December 2026. I also repaid my home loan.';
const read = (options = {}) => {
  state.refs = {};
  state.story = true;
  return readStory({ text: story, today: '2026-12-17', provider: byok, ...options });
};

test('A story takes one model call and only clean suggestions come back', async () => {
  state.slip = suggest([{ type: 'merchant', date: '2026-12-08' }, { type: 'papers', date: 'last week' },
    { type: 'loan', date: '2026-12-01' }, { type: 'merchant', date: '2026-12-08' },
    { type: 'card', date: '2026-02-30', amount: 500 }, { type: 'report', date: '2027-01-01' }]);
  const result = await read();
  assert.deepEqual(result, { cases: [{ type: 'merchant', date: '2026-12-08' }, { type: 'papers', date: null },
    { type: 'card', date: null }, { type: 'report', date: null }] });
  assert.equal(state.modelCalls.length, 1);
  const [{ body }] = state.modelCalls;
  assert.deepEqual(body.tools.map(t => t.function.name), ['website_suggest_cases']);
  assert.match(body.messages[0].content, /Today in India is 2026-12-17/);
  assert.equal(body.messages.at(-1).content, story);
  assert.equal(state.asks.length, 0);
  assert.equal(state.peers.length, 0);
});

test('A model that only talks suggests nothing', async () => {
  state.slip = () => ({ calls: [], content: 'You should call your bank about card 1234.' });
  assert.deepEqual(await read(), { cases: [] });
});

for (const [status, error] of [[401, 'PROVIDER'], [429, 'LIMIT']]) {
  test('A story refused with error ' + status + ' is reported', async () => {
    state.providerError = status;
    assert.deepEqual(await read(), { cases: [], httpStatus: status, error });
  });
}

test('Reading a story can be cancelled or can time out', async () => {
  state.stalled = true;
  const stop = new AbortController();
  setTimeout(() => stop.abort(), 50);
  assert.equal((await read({ signal: stop.signal })).error, 'CANCELLED');
  assert.equal((await read({ timeoutMs: 100 })).error, 'TIMEOUT');
});

test('the reader masks identifiers at the provider boundary even for a direct call', async () => {
  state.slip = suggest([]);
  await read({ text: 'UPI failed on 2026-12-01. IFSC ZZZZ0TEST01 and ID ००००\n००००  ००००.' });
  assert.equal(state.modelCalls.length, 1);
  const { body } = state.modelCalls[0];
  assert.equal(body.messages.at(-1).content, 'UPI failed on 2026-12-01. IFSC [number] and ID [number].');
  assert.doesNotMatch(JSON.stringify(body), /ZZZZ0TEST01|०/);
  assert.doesNotMatch(JSON.stringify(state.events), /ZZZZ0TEST01|०/);
});

test('A story never goes to a model without the visitor\'s own key', async () => {
  await assert.rejects(read({ provider: undefined }), { code: 'PROVIDER' });
  await assert.rejects(read({ provider: { ...byok, baseUrl: desk } }), { code: 'PROVIDER' });
  assert.equal(state.modelCalls.length, 0);
});

test('Google models get a stand-in signature on calls the page makes itself', async () => {
  state.slip = () => ({ calls: [], content: 'Sure.' });
  const result = await run({ provider: { ...byok, baseUrl: google } });
  assert.deepEqual(result.statuses, { payment: 'found', loan: 'found' });
  const sent = state.modelCalls.flatMap(call => call.body.messages).filter(m => m.tool_calls);
  assert.ok(sent.length > 0);
  assert.ok(sent.every(m => m.tool_calls[0].extra_content?.google?.thought_signature === 'skip_thought_signature_validator'));
});

test('Other providers are sent no extra fields', async () => {
  state.slip = () => ({ calls: [], content: 'Sure.' });
  await run({ provider: byok });
  assert.ok(state.modelCalls.flatMap(call => call.body.messages).every(m => !m.tool_calls?.some(c => c.extra_content)));
});

test('A provider that answers with a web page is reported, not counted as a success', async () => {
  state.html = true;
  const result = await run({ provider: byok });
  assert.deepEqual(result.errors, { payment: 'PROVIDER', loan: 'PROVIDER' });
  assert.deepEqual(result.records, {});
  assert.equal((await read()).error, 'PROVIDER');
});
