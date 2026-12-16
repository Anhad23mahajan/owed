// Only a fixed public request goes into a model conversation. No form input.
export const CHECK = 'Check selected cases';
export const BANKS = [
  {bank: 'one', name: 'Demo Bank One', origin: 'https://owed-bank-one.pages.dev'},
  {bank: 'two', name: 'Demo Bank Two', origin: 'https://owed-bank-two.pages.dev'}
].map(Object.freeze);
Object.freeze(BANKS);

export const CASES = [
  ['payment', 'one', /^PAY-\d{4}$/, 'get_payment_status'],
  ['card',    'one', /^CARD-\d{4}$/, 'get_card_status'],
  ['loan',    'two', /^LOAN-\d{4}$/, 'get_loan_papers_status'],
  ['report',  'two', /^CR-\d{4}$/, 'get_credit_complaint_status']
].map(([kind, bank, format, action]) => Object.freeze({
  kind, bank, format, action, ref: kind + '_ref', record: kind + '_record'
}));
Object.freeze(CASES);

export function problem(code, message) {
  return Object.assign(new Error(message), {code});
}

export function selectCases(refs) {
  const invalid = () => problem('INPUT', 'Choose a fictional reference in the format shown for each case.');
  if (!refs || typeof refs !== 'object' || Array.isArray(refs)) throw invalid();
  const selected = CASES.filter(c => Object.hasOwn(refs, c.ref));
  if (!selected.length || selected.length !== Object.keys(refs).length) throw invalid();
  for (const {ref, format} of selected) {
    if (typeof refs[ref] !== 'string' || !format.test(refs[ref])) throw invalid();
  }
  return selected;
}

function validDate(value) {
  // All three sites use the date in India, including around UTC midnight.
  const today = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    value <= today && Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value;
}

const rupees = n => Number.isSafeInteger(n) && n >= 0;
const interval = (start, end) => validDate(start) && (end === null || validDate(end) && end >= start);

const checks = {
  payment: row => ['upi_shop', 'upi_person'].includes(row.kind) &&
    rupees(row.amount_inr) && row.amount_inr > 0 && interval(row.debited_on, row.reversed_on),
  card: row => interval(row.closure_requested_on, row.closed_on) &&
    interval(row.dues_cleared_on, row.closed_on) && rupees(row.outstanding_inr),
  loan: row => interval(row.repaid_on, row.papers_returned_on) && typeof row.papers_lost_or_damaged === 'boolean',
  report: row => interval(row.filed_on, row.resolved_on)
};

// Fail closed on malformed or unexpected fields, separately for each record.
export function validRecord(kind, row) {
  const sizes = {payment: 5, card: 5, loan: 4, report: 3};
  return !!row && Object.getPrototypeOf(row) === Object.prototype &&
    Object.hasOwn(checks, kind) && Object.keys(row).length === sizes[kind] &&
    rupees(row.compensation_paid_inr) && checks[kind](row);
}
