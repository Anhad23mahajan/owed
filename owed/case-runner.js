import {DeskEngine, StoryEngine, routing} from './agents.js';
import {BANKS, CHECK, problem, selectCases} from './case-protocol.js';
import {openCalculation, openStory} from './site-actions.js';
import {redact} from './intake.js';

function createReview({refs, calculate, draftComplaint, onEvent, onRecord}, signal) {
  const selected = selectCases(refs);
  const banks = BANKS.map(b => ({...b, cases: selected.filter(c => c.bank === b.bank).map(c => c.kind)}))
    .filter(b => b.cases.length);
  if (banks.some(b => b.origin === location.origin)) {
    throw problem('ORIGIN', 'The desk and banks require separate web origins.');
  }
  if (typeof calculate !== 'function') throw problem('INPUT', 'A local calculation is required.');
  let calculation;
  const review = {
    signal, selected, banks, refs: {...refs}, approved: new Set(),
    statuses: {}, errors: {}, pending: {}, records: {}, summary: '',
    emit(event) {
      if (!signal.aborted) onEvent?.(event);
    },
    mark(kind, status, code) {
      if (signal.aborted || this.statuses[kind]) return;
      this.statuses[kind] = status;
      if (code) this.errors[kind] = code;
      const item = selected.find(c => c.kind === kind);
      this.emit({type: status, bank: item.bank, case: kind, ...(code && {code})});
      // The page draws an accepted record as it arrives. Events never carry record fields.
      if (status === 'found' && !signal.aborted) onRecord?.(kind, structuredClone(this.pending[item.record]));
    },
    finish(records) {
      // A failed final model response must not calculate twice.
      calculation ??= (async () => {
        this.records = structuredClone(records);
        if (!Object.keys(records).length) return;
        this.emit({type: 'calculating'});
        const summary = await calculate(structuredClone(records));
        if (typeof summary === 'string') this.summary = summary;
      })();
      return calculation;
    }
  };
  if (typeof draftComplaint === 'function') {
    review.draft = async () => { review.draftText = await draftComplaint(structuredClone(review.records)); };
  }
  return review;
}

// The 90-second budget covers orchestration and network time. Time spent
// waiting for the visitor's decision is excluded, as in Engine.askVisitor.
function deadline(timeoutMs) {
  let timer, start, left = timeoutMs, reject;
  const expired = new Promise((_, fail) => { reject = fail; });
  return {
    expired,
    resume() {
      start = Date.now();
      timer = setTimeout(() => reject(problem('TIMEOUT', 'Check timed out.')), Math.max(0, left));
    },
    pause() { clearTimeout(timer); left -= Date.now() - start; }
  };
}

export async function queryBanks({refs, consent, onEvent, onRecord, calculate, provider, draftComplaint, signal, timeoutMs = 90000}) {
  signal?.throwIfAborted();
  const controller = new AbortController();
  const review = createReview({refs, calculate, onEvent, onRecord, draftComplaint}, controller.signal);
  const route = routing(provider);
  const engine = new DeskEngine(review, route);
  const task = openCalculation(review);
  const clock = deadline(Math.min(timeoutMs, 90000));
  // The visitor can stop a check. What they already allowed and received stays.
  let stop;
  const stopped = new Promise((_, reject) => {
    stop = () => { review.cancelled = true; review.problem = 'CANCELLED'; reject(problem('CANCELLED', 'Check stopped.')); };
  });
  stopped.catch(() => {});
  signal?.addEventListener('abort', stop, {once: true});
  const asked = new Set();
  engine.onConsent = async info => {
    const peer = review.banks.find(b => new URL(b.origin).host === info.peerOrigin);
    if (review.signal.aborted || review.cancelled || !review.loaded || !peer || asked.has(peer.bank) ||
        info.kind !== 'network' || info.requestText !== CHECK || info.peerLabel !== peer.name) return 'decline';
    asked.add(peer.bank);
    review.emit({type: 'consent', bank: peer.bank});
    clock.pause();
    let approved = false;
    try { approved = await consent?.(structuredClone(peer)) === true; }
    catch { /* Missing or interrupted permission always means no access. */ }
    finally { if (!review.signal.aborted) clock.resume(); }
    if (review.signal.aborted || review.cancelled) return 'decline';
    if (!approved) {
      for (const kind of peer.cases) review.mark(kind, 'declined', 'DECLINED');
      return 'decline';
    }
    review.approved.add(peer.bank);
    review.emit({type: 'approved', bank: peer.bank});
    return 'allow';
  };

  try {
    review.emit({type: 'start'});
    clock.resume();
    try {
      await Promise.race([engine.start(route), clock.expired, stopped]);
      // The model's closing words are never shown or used: every figure comes from
      // the page's own calculation of records the visitor allowed.
      await Promise.race([
        engine.runTurn(CHECK, {slyData: {calculation_id: task.id}}),
        clock.expired,
        stopped
      ]);
    } catch (error) {
      if (error.code === 'PROVIDER' && !review.loaded && !review.problem) throw error;
      if (error.code === 'TIMEOUT') review.problem = 'TIMEOUT';
      else if (error.code === 'MANIFEST') review.problem = 'MANIFEST';
    }
    // An interrupted provider can fail between an accepted read and the
    // calculation tool. Recover only records already accepted by the runtime.
    const accepted = {};
    for (const {kind, record} of review.selected) {
      if (!review.statuses[kind]) review.mark(kind, 'unavailable', review.problem || 'UNAVAILABLE');
      if (review.statuses[kind] === 'found') accepted[record] = review.pending[record];
    }
    await review.finish(accepted);
    review.emit({type: 'done'});
    const {statuses, errors, records, summary, draftText, httpStatus} = review;
    return {records, statuses, errors, summary, ...(httpStatus && {httpStatus}), ...(draftText && {draftText})};
  } finally {
    signal?.removeEventListener('abort', stop);
    clock.pause();
    controller.abort();
    task.dispose();
    engine.resetHistory();
  }
}

// Ask the visitor's own model which cases their description contains. Only the story
// reader sees the words; the result is a list of types and dates for them to check.
export async function readStory({text, today, provider, signal, onEvent, timeoutMs = 45000}) {
  const route = routing(provider);
  if (!route.byokKey) throw problem('PROVIDER', 'A model of your own is needed.');
  const limit = AbortSignal.timeout(timeoutMs);
  const controller = new AbortController();
  const stop = AbortSignal.any([controller.signal, limit, ...(signal ? [signal] : [])]);
  // Even callers that bypass the page preview must pass through redaction.
  const story = {text: redact(text), today, cases: null, signal: stop, emit: onEvent};
  const engine = new StoryEngine(story, route);
  const task = openStory(story);
  const failed = () => ({cases: [], httpStatus: story.httpStatus,
    error: signal?.aborted ? 'CANCELLED' : limit.aborted ? 'TIMEOUT' : story.httpStatus === 429 ? 'LIMIT' : 'PROVIDER'});
  try {
    stop.throwIfAborted();
    const stopped = new Promise((_, reject) => stop.addEventListener('abort', () => reject(stop.reason), {once: true}));
    stopped.catch(() => {});
    await Promise.race([engine.start(route), stopped]);
    await Promise.race([engine.runTurn('Read the visitor description', {slyData: {story_id: task.id}}), stopped]);
    return story.failed || stop.aborted ? failed() : {cases: story.cases ?? []};
  } catch {
    return failed();
  } finally {
    controller.abort();
    task.dispose();
    engine.resetHistory();
  }
}
