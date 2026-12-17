import {CASES, validRecord} from './case-protocol.js';

// Only a turn started on this page can access its callbacks. A different
// caller, a concurrent check or an old dialog cannot reuse this context.
const reviews = new Map();

export function openCalculation(review) {
  const id = crypto.randomUUID();
  reviews.set(id, review);
  return {id, dispose: () => reviews.delete(id)};
}

// A story the visitor asked their model to read, waiting for its suggestions.
const stories = new Map();

export function openStory(story) {
  const id = crypto.randomUUID();
  stories.set(id, story);
  return {id, dispose: () => stories.delete(id)};
}

export const CASE_TYPES = ['merchant', 'transfer', 'atm', 'imps', 'papers', 'card', 'report'];

// Keep only known case types and real dates up to today. Anything else is dropped.
export function tidyCases(cases, today) {
  const seen = new Set(), list = [];
  const real = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= '2000-01-01' && d <= today &&
    Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d;
  for (const item of Array.isArray(cases) ? cases : []) {
    if (!CASE_TYPES.includes(item?.type)) continue;
    const date = real(item.date) ? item.date : null;
    if (seen.has(item.type + date)) continue;
    seen.add(item.type + date);
    list.push({type: item.type, date});
    if (list.length === 5) break;
  }
  return list;
}

const missing = {ok: false, reason: 'Start a new check on the Owed page.'};
const emptyInput = {type: 'object', properties: {}, additionalProperties: false};

export function registerActions(actions) {
  actions.register({
    name: 'suggest_cases',
    description: 'Show the visitor the cases found in their own description, for them to check. Nothing is saved until they confirm.',
    effect: 'read',
    inputSchema: {type: 'object', additionalProperties: false, required: ['cases'], properties: {cases: {type: 'array', maxItems: 5,
      items: {type: 'object', additionalProperties: false, required: ['type'], properties: {
        type: {type: 'string', enum: CASE_TYPES}, date: {type: 'string', maxLength: 10}}}}}},
    slyData: {reads: ['story_id']},
    execute(args, {slyData}) {
      const story = stories.get(slyData.story_id);
      if (!story) return missing;
      story.cases = tidyCases(args.cases, story.today);
      return {ok: true, summary: 'Owed will show these for the visitor to check.'};
    }
  });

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
