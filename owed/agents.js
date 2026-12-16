import {Engine} from './runtime/engine.js';
import {ActionRegistry} from './runtime/actions.js';
import {setActionWindowPrompt} from './runtime/action-transport.js';
import {fetchManifest, resolveUrl} from './runtime/remote.js';
import {BANKS, CHECK, problem, validRecord} from './case-protocol.js';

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

// A bank's manifest could point its network file or code bundle at another host
// that no permission card named. Refuse that before anything is fetched from it.
// This runs only after the visitor has allowed the bank.
async function assertSameOrigin(peer) {
  const {manifest, base} = await fetchManifest(peer.origin);
  const files = [...(manifest.networks ?? []).map(n => n.hocon), manifest.coded_tools?.bundle];
  if (files.some(file => file && new URL(resolveUrl(base, String(file))).origin !== peer.origin)) {
    throw problem('UNAVAILABLE', 'Partner files must come from the partner site.');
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
        if (!review.signal.aborted) review.mark(kind, 'unavailable', signal.aborted ? 'TIMEOUT' : 'UNAVAILABLE');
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
    // Only a fixed request is allowed to leave the desk. Restrict the
    // runtime's generic remote tool schema as well as checking consent.
    tools = tools.map(t => {
      if (!t.function.name.startsWith('demo_bank_')) return t;
      const parameters = {type: 'object', additionalProperties: false,
        properties: {request: {type: 'string', enum: [CHECK]}}, required: ['request']};
      return {type: 'function', function: {...t.function, parameters}};
    });
    let step = tools.length
      ? 'Call the available tools for the selected cases. Skip any tool absent this round.'
      : 'All available steps are complete. Give only a brief status.';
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
    const available = new Set(tools.map(t => t.function.name));
    for (const {function: fn} of reply.toolCalls) {
      if (!available.delete(fn.name)) {
        review.problem ||= 'PROVIDER';
        throw problem('PROVIDER', 'Unexpected model action.');
      }
    }
    return reply;
  };
  return scoped;
}

export class DeskEngine extends Engine {
  constructor(review, route) {
    super({originUrl: location.origin, ...route});
    this.review = review;
    this.actions = new CaseActions(review);
    // A fictional record never needs a login or a popup.
    setActionWindowPrompt(async () => { throw new Error('Bank frame unavailable.'); });
    this.trace.addEventListener('event', ({detail: e}) => {
      if (review.signal.aborted) return;
      if (e.kind === 'model_call' && e.httpStatus === 429) review.problem = 'LIMIT';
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
    const {network, manifest} = await this.loadTop();
    if (network.name !== 'owed_desk' || network.findFrontMan() !== 'owed_guide' ||
        manifest.networks[0].front_man !== 'owed_guide') {
      throw problem('MANIFEST', 'Owed could not verify its network.');
    }
    const router = manifest.llm_router;
    if (route.byokKey && (this.mockLLM || this.publisherFundedLLM ||
        this.userRouter.baseUrl !== route.routerOverride ||
        (router.publisher_funded && sameHost(new URL(route.routerOverride), router.base_url)))) {
      throw invalidProvider();
    }
    this.top.llm = turnClient(this.top.llm, this.review);
  }

  async resolveRemote(ref, chain, span, manifest, base) {
    const review = this.review;
    const peer = review.banks.find(b => ref === b.origin + '/demo_bank_' + b.bank);
    if (review.signal.aborted || !peer || !review.approved.has(peer.bank) || base !== this.top.base) {
      throw problem('UNAVAILABLE', 'Partner is outside this check.');
    }
    // A stalled partner must leave time for the other bank in the same turn.
    let timer, abort;
    try {
      const session = await Promise.race([
        assertSameOrigin(peer).then(() => super.resolveRemote(ref, chain, span, manifest, base)),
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
      const code = error.code === 'TIMEOUT' ? 'TIMEOUT' : 'UNAVAILABLE';
      for (const kind of peer.cases) review.mark(kind, 'unavailable', code);
      throw problem(code, 'Partner could not be reached.');
    } finally {
      clearTimeout(timer);
      review.signal.removeEventListener('abort', abort);
    }
  }
}
