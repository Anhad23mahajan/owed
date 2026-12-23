import {Engine} from './runtime/engine.js';
import {ActionRegistry} from './runtime/actions.js';
import {setActionWindowPrompt} from './runtime/action-transport.js';
import {resolveUrl} from './runtime/remote.js';
import {BANKS, CHECK, problem, validRecord} from './case-protocol.js';
import {tidyCases} from './site-actions.js';

function invalidProvider() {
  return problem('PROVIDER', 'Choose a separate HTTPS model provider, model and key for this session.');
}

export function routing(provider) {
  if (!provider) return {};
  const {baseUrl, apiKey, model} = provider;
  let url;
  try { url = new URL(baseUrl); } catch { throw invalidProvider(); }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash ||
      [location.origin, ...BANKS.map(b => b.origin)].some(origin => sameHost(url, origin)) ||
      typeof model !== 'string' || !model.trim() || typeof apiKey !== 'string' ||
      !apiKey.trim() || apiKey.trim() === 'demo') throw invalidProvider();
  return {routerOverride: url.href.replace(/\/$/, ''), modelOverride: model.trim(), byokKey: apiKey.trim()};
}

function sameHost(url, origin) {
  return url.hostname.replace(/\.$/, '') === new URL(origin).hostname.replace(/\.$/, '');
}

// Check the exact manifest the runtime will use, before it fetches a network.
function assertSameOrigin(base, manifest) {
  const files = [...(manifest.networks ?? []).map(n => n.hocon), manifest.coded_tools?.bundle];
  if (files.some(file => file && new URL(resolveUrl(base, String(file))).origin !== base)) {
    throw problem('UNAVAILABLE', 'Partner files must come from the partner site.');
  }
}

// Runtime asset fetches do not take a signal. If one finishes late, stop at
// the next boundary before fetching more files or opening a partner frame.
class GuardedEngine extends Engine {
  constructor(turn, route) {
    super({originUrl: location.origin, ...route});
    this.turn = turn;
    this.loadingPeers = new Set();
  }

  checkLoading(base) {
    this.turn.signal.throwIfAborted();
    if (this.turn.cancelled || (base !== location.origin && !this.loadingPeers.has(base))) {
      throw problem('UNAVAILABLE', 'This check has ended.');
    }
  }

  async _compile(base, manifest, entry, options) {
    this.checkLoading(base);
    if (base !== location.origin) assertSameOrigin(base, manifest);
    const result = await super._compile(base, manifest, entry, options);
    this.checkLoading(base);
    return result;
  }

  _loadPublishedLinks(base, network) {
    this.checkLoading(base);
    return super._loadPublishedLinks(base, network);
  }
}

// Restrict the bridge catalog to the selected, read-only contract. A bank
// cannot add a write, ask for other fields or put record details in a summary.
class CaseActions extends ActionRegistry {
  constructor(review) {
    super();
    this.review = review;
  }

  register(scope, definition, execute = definition.execute) {
    const review = this.review;
    if (scope.base === location.origin) return super.register(scope, definition, execute);
    const peer = review.banks.find(b => b.origin === scope.base && scope.network === 'demo_bank_' + b.bank);
    const item = review.selected.find(c => c.bank === peer?.bank && c.action === definition.name);
    if (!item || !review.approved.has(peer.bank) || definition.effect !== 'read' ||
        definition.availability !== 'bridge') return;
    const {kind, ref, record} = item;
    const {reads, writes} = definition.slyData || {};
    if (reads?.length !== 1 || reads[0] !== ref || writes?.length !== 1 || writes[0] !== record) return;
    const safe = {
      name: item.action, description: 'Read the selected ' + kind + ' status using private context. Use empty arguments.',
      effect: 'read', availability: 'bridge', timeoutMs: 15000,
      inputSchema: {type: 'object', properties: {}, additionalProperties: false},
      slyData: {reads: [ref], writes: [record]}
    };
    return super.register(scope, safe, async (args, context) => {
      const unavailable = {ok: false, summary: 'Read unavailable.'};
      if (review.signal.aborted || context.slyData[ref] !== review.refs[ref]) return unavailable;
      review.emit({type: 'reading', bank: peer.bank, case: kind});
      const signal = AbortSignal.any([review.signal, context.signal]);
      let result;
      try { result = await execute(args, {...context, signal}); }
      catch {
        if (!review.signal.aborted) review.mark(kind, 'unavailable', signal.aborted ? 'BANK_TIMEOUT' : 'UNAVAILABLE');
        return unavailable;
      }
      if (signal.aborted) return unavailable;
      if (result?.found === false) {
        review.mark(kind, 'not-found', 'NOT_FOUND');
        return {found: false, summary: 'Record not found.'};
      }
      const row = result?.sly_data?.[record];
      if (result?.found !== true || !validRecord(kind, row)) {
        review.mark(kind, 'unavailable', 'INVALID_RECORD');
        return unavailable;
      }
      // Keep only a validated receipt. It is usable after the runtime applies
      // both networks' allow rules and announces that it accepted this key.
      review.pending[record] = row;
      return {found: true, summary: 'Record found.', sly_data: {[record]: row}};
    });
  }
}

// Every allowed tool takes either nothing or the one fixed request, so the
// page writes the arguments itself.
const fixedArguments = tool => JSON.stringify(tool.function.parameters?.properties?.request ? {request: CHECK} : {});

// A real model can answer in words, invent arguments or call extra tools. Keep
// only the calls this round allows, and make the next call if there is none.
const isGoogle = url => /(^|\.)googleapis\.com$/.test(new URL(url).hostname);
// A web page, plain JSON or an error event answered with 200 is not a chat reply.
const noReply = r => r.finishReason === 'error' || (!r.toolCalls.length && !r.content && !r.finishReason);

function followSteps(reply, tools, sign) {
  const open = new Map(tools.map(t => [t.function.name, t]));
  const calls = [];
  for (const call of reply.toolCalls) {
    const tool = open.get(call.function.name);
    if (!tool) continue;
    open.delete(call.function.name);
    calls.push({...call, function: {name: call.function.name, arguments: fixedArguments(tool)}});
  }
  if (!calls.length && tools.length) {
    const {name} = tools[0].function;
    calls.push({id: 'page_' + name, type: 'function', function: {name, arguments: fixedArguments(tools[0])}});
  }
  // Gemini 3 rejects a step whose first function call has no signature. A call the
  // page made, or moved to first place, gets Google's stand-in value.
  if (sign && calls.length && !calls[0].extra_content?.google?.thought_signature) {
    calls[0] = {...calls[0], extra_content: {google: {thought_signature: 'skip_thought_signature_validator'}}};
  }
  return {...reply, toolCalls: calls};
}

// Present only legal steps. The engine gives sibling tools the same snapshot
// of private context, so load, delegated reads and calculation need separate
// rounds. Both browser://mock and streamed providers use this same boundary.
function turnClient(client, review) {
  const scoped = Object.create(client);
  scoped.chat = async options => {
    review.signal.throwIfAborted();
    const used = new Set(options.messages.filter(m => m.role === 'tool').map(m => m.name));
    let tools = options.tools.filter(t => !used.has(t.function.name));
    const guide = options.tools.some(t => t.function.name === 'website_load_cases');
    if (guide) {
      const steps = ['website_load_cases', ...review.banks.map(b => 'ask_bank_' + b.bank), 'website_calculate_owed'];
      if (review.draft) steps.push('website_draft_complaint');
      const next = steps.find(name => !used.has(name));
      if (next === 'website_calculate_owed') review.ready = true;
      tools = tools.filter(t => t.function.name === next);
    }
    // Closing words are never shown or used, so no model call is spent on them.
    // A slow model then has time for both banks within 90 seconds.
    if (!tools.length) return {content: 'Done.', toolCalls: [], finishReason: 'stop', usage: null, model: 'page'};
    // Only a fixed request is allowed to leave the desk. Restrict the
    // runtime's generic remote tool schema as well as checking consent.
    tools = tools.map(t => {
      if (!t.function.name.startsWith('demo_bank_')) return t;
      const parameters = {type: 'object', additionalProperties: false,
        properties: {request: {type: 'string', enum: [CHECK]}}, required: ['request']};
      return {type: 'function', function: {...t.function, parameters}};
    });
    let step = 'Call the available tools for the selected cases. Skip any tool absent this round.';
    if (guide && review.draft) step += ' The visitor explicitly requested a private draft after calculation.';
    const [system, ...history] = options.messages;
    const messages = [{...system, content: system.content + '\n' + step}, ...history];
    const signal = options.signal ? AbortSignal.any([review.signal, options.signal]) : review.signal;
    let reply;
    try { reply = await client.chat({...options, signal, messages, tools}); }
    catch {
      // A provider error can include its submitted credentials. Never forward
      // its text to the calling agent, another provider request or the page.
      review.problem ||= signal.aborted ? 'TIMEOUT' : 'PROVIDER';
      throw problem(review.problem, 'The model did not finish this step.');
    }
    signal.throwIfAborted();
    if (noReply(reply)) {
      review.problem ||= 'PROVIDER';
      throw problem(review.problem, 'The model did not finish this step.');
    }
    return followSteps(reply, tools, isGoogle(client.baseUrl));
  };
  return scoped;
}

// Load this site's own network and make sure a visitor's key goes where they chose.
async function loadDesk(engine, route) {
  const {network, manifest} = await engine.loadTop();
  if (network.name !== 'owed_desk' || network.findFrontMan() !== 'owed_guide' ||
      manifest.networks[0].front_man !== 'owed_guide') {
    throw problem('MANIFEST', 'Owed could not verify its network.');
  }
  const router = manifest.llm_router;
  if (route.byokKey && (engine.mockLLM || engine.publisherFundedLLM ||
      engine.userRouter.baseUrl !== route.routerOverride ||
      (router.publisher_funded && sameHost(new URL(route.routerOverride), router.base_url)))) {
    throw invalidProvider();
  }
}

// Reading a visitor's story: the front agent only hands it to the story reader, so
// the page makes that call itself and only the reader uses the visitor's model.
function storyClient(client, story) {
  const scoped = Object.create(client);
  const say = (toolCalls = []) => ({content: '', toolCalls, finishReason: toolCalls.length ? 'tool_calls' : 'stop', usage: null, model: 'page'});
  scoped.chat = async options => {
    story.signal.throwIfAborted();
    if (options.messages.some(m => m.role === 'tool')) return say();
    if (options.tools.some(t => t.function.name === 'story_reader')) {
      return say([{id: 'page_story_reader', type: 'function', function: {name: 'story_reader', arguments: JSON.stringify({request: story.text})}}]);
    }
    const tools = options.tools.filter(t => t.function.name === 'website_suggest_cases');
    if (!tools.length) return say();
    const [system, ...history] = options.messages;
    const messages = [{...system, content: system.content + '\nToday in India is ' + story.today + '.'}, ...history];
    const signal = options.signal ? AbortSignal.any([story.signal, options.signal]) : story.signal;
    let reply;
    try {
      reply = await client.chat({...options, signal, messages, tools});
      if (noReply(reply)) throw new Error('No reply.');
    } catch {
      // As with a bank check, a provider's error text is never passed on.
      story.failed = true;
      throw problem('PROVIDER', 'The model did not finish this step.');
    }
    const made = reply.toolCalls.find(c => c.function.name === 'website_suggest_cases');
    if (!made) return say();
    let cases;
    try { cases = JSON.parse(made.function.arguments).cases; } catch { /* Unreadable: treated as none. */ }
    return {...reply, content: '', toolCalls: [{...made, function: {name: made.function.name,
      arguments: JSON.stringify({cases: tidyCases(cases, story.today).map(c => c.date ? c : {type: c.type})})}}]};
  };
  return scoped;
}

export class StoryEngine extends GuardedEngine {
  constructor(story, route) {
    super(story, route);
    this.story = story;
    this.trace.addEventListener('event', ({detail: e}) => {
      if (e.kind === 'model_call' && e.httpStatus >= 400) story.httpStatus = e.httpStatus;
      if (e.phase !== 'start' || story.signal.aborted) return;
      const agent = this.trace.spans.get(e.parent)?.agent;
      if (e.kind === 'model_call') story.emit?.({type: 'model', agent, model: e.model, host: e.routerHost});
      if (e.kind === 'tool') story.emit?.({type: 'tool', agent, tool: e.tool});
    });
  }

  async start(route) {
    await loadDesk(this, route);
    this.top.llm = storyClient(this.top.llm, this.story);
  }
}

export class DeskEngine extends GuardedEngine {
  constructor(review, route) {
    super(review, route);
    this.review = review;
    this.actions = new CaseActions(review);
    // A fictional record never needs a login or a popup.
    setActionWindowPrompt(async () => { throw new Error('Bank frame unavailable.'); });
    this.trace.addEventListener('event', ({detail: e}) => {
      if (review.signal.aborted) return;
      // The Activity page shows the agent run by name only: never arguments or records.
      const agent = () => this.trace.spans.get(e.parent)?.agent;
      if (e.kind === 'model_call') {
        if (e.httpStatus === 429) review.problem = 'LIMIT';
        if (e.httpStatus >= 400) review.httpStatus = e.httpStatus;
        if (e.phase === 'start') review.emit({type: 'model', agent: agent(), model: e.model, host: e.routerHost, mock: e.mock});
      }
      if (e.kind === 'tool' && e.phase === 'start') review.emit({type: 'tool', agent: agent(), tool: e.tool});
      if (e.kind === 'remote_fetch' && e.phase === 'start') review.emit({type: 'fetch', host: e.peerOrigin});
      if (e.kind !== 'sly_data_accepted') return;
      const peer = review.banks.find(b => new URL(b.origin).host === e.peerOrigin);
      if (!peer || !review.approved.has(peer.bank)) return;
      for (const item of review.selected) {
        if (item.bank === peer.bank && e.keys.includes(item.record) && review.pending[item.record]) {
          review.mark(item.kind, 'found');
        }
      }
    });
  }

  async start(route) {
    await loadDesk(this, route);
    this.top.llm = turnClient(this.top.llm, this.review);
  }

  async resolveRemote(ref, chain, span, manifest, base) {
    const review = this.review;
    const peer = review.banks.find(b => ref === b.origin + '/demo_bank_' + b.bank);
    if (review.cancelled || review.signal.aborted || !peer || !review.approved.has(peer.bank) || base !== this.top.base) {
      throw problem('UNAVAILABLE', 'Partner is outside this check.');
    }
    // A stalled partner must leave time for the other bank in the same turn.
    let timer, abort;
    this.loadingPeers.add(peer.origin);
    try {
      const session = await Promise.race([
        super.resolveRemote(ref, chain, span, manifest, base),
        new Promise((_, reject) => {
          abort = () => reject(problem('TIMEOUT', 'Partner took too long.'));
          timer = setTimeout(abort, 15000);
          review.signal.addEventListener('abort', abort, {once: true});
        })
      ]);
      if (session.network.findFrontMan() !== 'bank_' + peer.bank + '_assistant') {
        throw problem('UNAVAILABLE', 'Unexpected bank network.');
      }
      session.llm = turnClient(session.llm, review);
      return session;
    } catch (error) {
      const code = error.code === 'TIMEOUT' ? 'BANK_TIMEOUT' : 'UNAVAILABLE';
      for (const kind of peer.cases) review.mark(kind, 'unavailable', code);
      throw problem(code, 'Partner could not be reached.');
    } finally {
      this.loadingPeers.delete(peer.origin);
      clearTimeout(timer);
      review.signal.removeEventListener('abort', abort);
    }
  }
}
