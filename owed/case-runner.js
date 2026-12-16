import {DeskEngine, routing} from './agents.js';
import {BANKS, CHECK, problem, selectCases} from './case-protocol.js';
import {openCalculation} from './site-actions.js';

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

export async function queryBanks({refs, consent, onEvent, onRecord, calculate, provider, draftComplaint, timeoutMs = 90000}) {
  const controller = new AbortController();
  const review = createReview({refs, calculate, onEvent, onRecord, draftComplaint}, controller.signal);
  const route = routing(provider);
  const engine = new DeskEngine(review, route);
  const task = openCalculation(review);
  const clock = deadline(Math.min(timeoutMs, 90000));
  const asked = new Set();
  engine.onConsent = async info => {
    const peer = review.banks.find(b => new URL(b.origin).host === info.peerOrigin);
    if (review.signal.aborted || !review.loaded || !peer || asked.has(peer.bank) ||
        info.kind !== 'network' || info.requestText !== CHECK || info.peerLabel !== peer.name) return 'decline';
    asked.add(peer.bank);
    review.emit({type: 'consent', bank: peer.bank});
    clock.pause();
    let approved = false;
    try { approved = await consent?.(structuredClone(peer)) === true; }
    catch { /* Missing or interrupted permission always means no access. */ }
    finally { if (!review.signal.aborted) clock.resume(); }
    if (review.signal.aborted) return 'decline';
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
      await Promise.race([engine.start(route), clock.expired]);
      const answer = await Promise.race([
        engine.runTurn(CHECK, {slyData: {calculation_id: task.id}}),
        clock.expired
      ]);
      // Never use a provider's answer for an amount, URL, record or draft.
      // Keep only short, plain status text from a completed non-mock turn.
      const status = answer?.text?.trim();
      if (!engine.mockLLM && review.summary && status?.length <= 320 &&
          /^[A-Za-z ,.'’!?()–—-]+$/.test(status) && !/https?|www|secret|password|key|token|pin|otp|credential|account|login/i.test(status) &&
          // A model or a partner must not be able to tell the visitor to do something.
          !/\b(share|send|transfer|phone|email|download|install|call|click|visit|pay|contact|enter|submit|provide)\b/i.test(status) &&
          !status.includes(provider?.apiKey || '\u0000')) review.explanation = status;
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
    const {statuses, errors, records, summary, draftText} = review;
    return {records, statuses, errors, summary, ...(review.explanation && {explanation:review.explanation}), ...(draftText && {draftText})};
  } finally {
    clock.pause();
    controller.abort();
    task.dispose();
    engine.resetHistory();
  }
}
