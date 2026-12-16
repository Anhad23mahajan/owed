import {CASES, validRecord} from './case-protocol.js';

// Only a turn started on this page can access its callbacks. A different
// caller, a concurrent check or an old dialog cannot reuse this context.
const reviews = new Map();

export function openCalculation(review) {
  const id = crypto.randomUUID();
  reviews.set(id, review);
  return {id, dispose: () => reviews.delete(id)};
}

const missing = {ok: false, reason: 'Start a new check on the Owed page.'};
const emptyInput = {type: 'object', properties: {}, additionalProperties: false};

export function registerActions(actions) {
  actions.register({
    name: 'load_cases',
    description: 'Load the selections once. Use only the listed helpers. References are transferred privately.',
    effect: 'read', inputSchema: emptyInput,
    slyData: {reads: ['calculation_id'], writes: CASES.map(c => c.ref)},
    execute(_args, {slyData}) {
      const review = reviews.get(slyData.calculation_id);
      if (!review || review.loaded) return missing;
      review.loaded = true;
      return {ok: true, helpers: review.banks.map(b => 'ask_bank_' + b.bank), sly_data: review.refs};
    }
  });

  actions.register({
    name: 'calculate_owed',
    description: 'Calculate in the browser after every requested helper has finished. Private facts and amounts stay on the page.',
    effect: 'read', inputSchema: emptyInput,
    slyData: {reads: ['calculation_id', ...CASES.map(c => c.record)], writes: ['review_complete']},
    async execute(_args, {slyData}) {
      const review = reviews.get(slyData.calculation_id);
      if (!review?.loaded || !review.ready) return missing;
      const records = {};
      for (const {kind, record} of review.selected) {
        if (review.statuses[kind] !== 'found') continue;
        if (!validRecord(kind, slyData[record])) return missing;
        records[record] = slyData[record];
      }
      await review.finish(records);
      return {ok: true, reviewed: Object.keys(records).length,
        summary: 'Review the selected cases on Owed.', sly_data: {review_complete: true}};
    }
  });

  actions.register({
    name: 'draft_complaint',
    description: 'After an explicit request, prepare a private draft on Owed for review. Nothing is filed or sent.',
    effect: 'read', inputSchema: emptyInput,
    slyData: {reads: ['calculation_id', 'review_complete']},
    async execute(_args, {slyData}) {
      const review = reviews.get(slyData.calculation_id);
      if (!slyData.review_complete || !review?.draft || !Object.keys(review.records).length) return missing;
      // The draft text does not enter a tool receipt, the trace or the model.
      await review.draft();
      return {ok: true, summary: 'The draft is ready for review on Owed. Nothing was sent.'};
    }
  });
}
