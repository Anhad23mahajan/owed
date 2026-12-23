// Owed intake. Trained in memory on these hand-written examples only.
// No user text is saved or used to train. The result suggests a form to review,
// never eligibility. Confidence is a model score, not a probability of payment.
const samples = {
  merchant: [
    'UPI payment to a merchant failed', 'I paid a shop by UPI', 'The cashier never got my payment',
    'Store payment was debited', 'Scanned a merchant QR', 'Payment to the shop did not go through',
    'The store got no confirmation', 'UPI payment to a shop', 'My restaurant bill payment failed',
    'I paid a vendor', 'Money never reached the merchant', 'The merchant never got a message',
    'I used UPI at a shop but money was taken twice', 'Merchant transaction still pending',
    'Shop payment reversal delayed', 'Merchant UPI never reversed', 'My shopkeeper did not get the money'
  ],
  transfer: [
    'UPI transfer to a friend', 'I sent money to my sister', 'My brother has not received my transfer',
    'Beneficiary not credited', 'I transferred to a person', 'UPI to my father failed',
    'My account was debited but the recipient was not credited', 'Personal UPI transfer failed',
    'Money sent to a friend is stuck', 'The receiver did not get my funds', 'I paid a person through UPI',
    'Person to person transfer', 'I paid a friend', 'UPI beneficiary account is still empty',
    'UPI P2P', 'I sent funds to my family', 'Funds transfer via UPI was not credited'
  ],
  upi: [
    'UPI payment failed', 'My UPI transaction failed', 'The money is still gone',
    'UPI debit is pending', 'UPI failed to reverse', 'I made a payment and it failed',
    'My payment failed and I was charged', 'Payment not reversed', 'UPI debited',
    'I got my money back after a failed UPI transaction', 'UPI was unsuccessful',
    'The UPI payment is still pending', 'UPI did not go through', 'UPI transfer',
    'I sent money on UPI', 'My payment was deducted', 'UPI'
  ],
  papers: [
    'My loan was closed but I have no documents', 'Where are the original property papers',
    'I have paid off my mortgage', 'Home loan repaid but still waiting for the deeds',
    'My bank is holding my title deed', 'I repaid my loan but did not get my documents',
    'The papers were lost after final payment on my loan', 'Bank has not released the property documents',
    'I paid off my housing loan', 'Outstanding property documents after loan closure',
    'Loan settlement done', 'I settled the loan', 'Loan papers',
    'Still waiting on the deeds', 'I have cleared my home loan and want my documents back',
    'I closed my home loan', 'I closed my loan', 'Mortgage repaid', 'The bank closed my housing loan',
    'My loan closed', 'Property papers not returned', 'The title papers are missing'
  ],
  unsupported: [
    'I want a home loan', 'I applied for a mortgage', 'The loan was not approved',
    'My loan application was rejected', 'How much interest will I pay', 'I want a credit card',
    'I lost my debit card', 'My credit report has an error', 'Credit card not closed',
    'What is UPI', 'My UPI PIN is locked', 'How do I pay a shop', 'How can I use UPI',
    'The bank is closed', 'What is the weather', 'My order was cancelled', 'I need a refund',
    'Cash not dispensed at ATM', 'Hello', 'My friend needs a loan', 'Money saving tips',
    'A credit card payment to a shop failed', 'My card was charged', 'Which documents do I need',
    'The bank promised a new card', 'Help with my account', 'My monthly EMI is due', 'My loan is overdue',
    'How do I send money to a friend', 'How can I pay a merchant', 'What is a UPI transaction'
  ]
};

function normalize(text) {
  return text.toLowerCase()
    .replace(/\b(?:p2m|vendor|shopkeeper|shop|store|seller|retailer|cashier|grocery|restaurant|cafe|supermarket|chemist|pharmacy|shops|merchants|online shop)\b/g, 'merchant')
    .replace(/\b(?:beneficiary|payee|recipient|receiver)\b/g, 'beneficiary')
    .replace(/\b(?:friend|friends|sister|brother|mother|father|cousin|uncle|aunt|dad|mum|mom|family|wife|husband|roommate|colleague|p2p)\b/g, 'person')
    .replace(/\b(?:title deeds?|deeds?)\b/g, 'deed')
    .replace(/\b(?:documents?|papers?|docs?)\b/g, 'papers')
    .replace(/\b(?:settled|repaid|cleared|fully paid|paid off|paid back)\b/g, 'repaid')
    .replace(/\b(?:mortgage|loans?)\b/g, 'loan')
    .replace(/\b(?:payments?|paid)\b/g, 'payment')
    .replace(/\b(?:transactions?|txn)\b/g, 'transaction')
    .replace(/\b(?:failure|fail|unsuccessful|declined)\b/g, 'failed')
    .replace(/\b(?:debited|deducted|charged)\b/g, 'debit')
    .replace(/\b(?:to|a|an|by|with|is|and|i|it|the|my|at|as|on|day|days|ago|was|have|has|for|of)\b/g, ' ')
    .replace(/[^a-z]+/g, ' ').trim();
}

function features(s) {
  const tokens = normalize(s).split(' ').filter(Boolean);
  const out = new Set(tokens);
  for (let i = 1; i < tokens.length; i++) out.add(tokens[i - 1] + ' ' + tokens[i]);
  return [...out];
}

// Sparse multinomial logistic regression. The deterministic interleaving keeps
// training reproducible in browsers and avoids a whole final epoch on one label.
const labels = Object.keys(samples);
const weights = new Map();
function scores(xs) {
  const z = labels.map(() => 0);
  for (const key of xs) {
    const w = weights.get(key);
    if (w) for (let j = 0; j < z.length; j++) z[j] += w[j];
  }
  const top = Math.max(...z);
  const exp = z.map(t => Math.exp(t - top));
  const total = exp.reduce((a,b) => a + b);
  return exp.map(t => t / total);
}

const rows = labels.flatMap((k, label) =>
  samples[k].map((s, i) => ({ i, label, xs: features(s) }))).sort((a,b) => a.i - b.i);
for (const {xs} of rows) for (const x of xs) weights.set(x, new Float64Array(labels.length));
for (let epoch = 0; epoch < 35; epoch++) {
  for (const {xs, label} of rows) {
    const p = scores(xs);
    for (const key of xs) {
      const w = weights.get(key);
      for (let i = 0; i < p.length; i++) {
        w[i] += 0.08 * (Number(i === label) - p[i] - 0.012 * w[i]);
      }
    }
  }
}

const WRONG = /\b(?:no|not|never|without|failed|pending|stuck|but|(?:didn|wasn|hasn|haven|couldn|isn|won|doesn)[’']?t)\b/i;

function predict(s) {
  if (/\b(credit )?card\b/i.test(s) && !/\bdebit\b/i.test(s) && /\b(clos(?:e|ed|ing|ure)|cancell?ation)\b/i.test(s)) return {type:'card',confidence:.85};
  if (/\b(?:credit report|cibil|credit bureau)\b/i.test(s) && /\b(complaint|complained|dispute|correction)\b/i.test(s)) return {type:'report',confidence:.85};
  // ATM and IMPS need a sign that something went wrong, not just the word.
  const wrong = WRONG.test(s);
  if (/\bimps\b/i.test(s) && wrong) return {type:'imps',confidence:.85};
  if (/\batm\b/i.test(s) && wrong && /\b(?:cash|money|amount|debit(?:ed)?|deducted|dispense[ds]?|withdr[ae]w\w*)\b/i.test(s)) return {type:'atm',confidence:.85};
  const xs = features(s);
  const t = new Set(xs);
  const p = scores(xs);
  const best = Math.max(...p);
  const result = (type, confidence = best) => ({ type, confidence: Math.min(99, Math.round(confidence * 100)) / 100 });
  const skip = result('unsupported');
  const candidate = labels[p.indexOf(best)];
  if (candidate === 'unsupported' || best < 0.35) return skip;
  // Require positive evidence of the payment channel or recipient. A QR code
  // alone says nothing about whether this was a merchant or a personal payment.
  if (candidate === 'papers') {
    return t.has('deed') || (t.has('papers') && (t.has('loan') || t.has('property') || t.has('original')))
      || (t.has('loan') && /\b(repaid|closed|settlement|closure)\b/.test(normalize(s))) ? result('papers') : skip;
  }
  if (/\b(card|atm|imps|neft|rtgs|pin|password|scam|fraud|unauthori[sz]ed|cancelled|canceled)\b/i.test(s)) return skip;
  if (!xs.some(x => /^(upi|payment|transaction|sent|debit|transfer|transferred|credited|money|funds)$/.test(x))) return skip;
  const shop = t.has('merchant');
  const person = t.has('person') || t.has('beneficiary');
  if (candidate === 'merchant' && shop && !person) return result('merchant');
  if (candidate === 'transfer' && person && !shop) return result('transfer');
  return result('upi', Math.min(best, shop || person ? 0.55 : 0.95));
}

export function classify(text) {
  return typeof text === 'string' ? predict(text.slice(0, 4000)).type : 'unsupported';
}

const months = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
const month = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const monthFirst = new RegExp('\\b' + month + ' +([0-9]{1,2})(?:st|nd|rd|th)?,? +([0-9]{4})\\b', 'gi');
const dayFirst = new RegExp('\\b([0-9]{1,2})(?:st|nd|rd|th)? +' + month + ',? +([0-9]{4})\\b', 'gi');

function valid(s) {
  return /^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0,10) === s;
}

function parseDate(s, asOf, type) {
  if (!valid(asOf) || /\b(about|around|nearly|roughly|approximately|almost|over|more than|less than)\b/i.test(s)) return null;
  if (/\b(?:got|received) (?:my |the )?(?:money back|refund)\b/i.test(s) ||
      /\d[.\-]\d+\s+days?\s+ago\b/i.test(s)) return null;
  const dates = new Set();
  const add = (year,m,d) => dates.add([year, String(m).padStart(2,'0'), d.padStart(2,'0')].join('-'));
  for (const m of s.matchAll(/\b\d{4}-\d{2}-\d{2}\b/g)) dates.add(m[0]);
  for (const [,mon,d,y] of s.matchAll(monthFirst)) add(y,months.indexOf(mon.toLowerCase().slice(0,3))+1,d);
  for (const [,d,mon,y] of s.matchAll(dayFirst)) add(y,months.indexOf(mon.toLowerCase().slice(0,3))+1,d);
  for (const [,d,m,y] of s.matchAll(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/g)) {
    if (+d <= 12 && +m <= 12 && +d !== +m) return null;
    add(y,m,d);
  }
  for (const m of s.matchAll(/\b(\d{1,4})\s+days?\s+ago\b|\b(today|yesterday)\b/gi)) {
    const offset = m[1] ? +m[1] : (m[2].toLowerCase() === 'today' ? 0 : 1);
    dates.add(new Date(Date.parse(asOf) - offset * 86400000).toISOString().slice(0,10));
  }
  const [date] = dates;
  if (dates.size !== 1 || !valid(date) || date > asOf) return null;
  // Avoid using the resolution or complaint date as the original event date.
  // In a card case the request starts the clock. In a loan case "the bank
  // closed my loan" may describe repayment, so keep this guard card-specific.
  const done = s.replace(/\b(?:not|never)\s+(?:yet\s+)?(?:been\s+)?(?:resolved|rectified|corrected|closed)\b/gi, '');
  if (type === 'card' && /\b(?:(?:was|were|got|been|bank|issuer|they)\s+(?:finally\s+)?closed|closed\s+(?:it|by\s+the\s+bank))\b/i.test(done)) return null;
  if (type === 'report' && /\b(?:was|were|got|been|is|they|bureau|bank|cibil|lender)\s+(?:finally\s+)?(?:resolved|rectified|corrected|closed)\b/i.test(done)) return null;
  if (/\b(?:came\s+back|handed\s+(?:over|back)|got\s+(?:my\s+|the\s+)?(?:papers|documents|money)\s+back)\s+(?:on\s+)?(?:\d|today|yesterday|[a-z]{3,9}\s+\d)/i.test(s)) return null;
  if (/\b(refunded|reversed|complained|filed|contacted|called|reported|replied|credited|released|returned|lost|damaged)\s+(?:on\s+)?(?:\d|today|yesterday|[a-z]{3,9}\s+\d)/i.test(s)) return null;
  return date;
}

// Best effort only. A visitor should still omit identifiers from their story.
// A calendar date that stands on its own, not joined to more digits.
const LONE_DATE = /(?<!\p{Nd}[-./]?)(?:(?:19|20)\d\d[-./](?:1[0-2]|0?[1-9])[-./](?:3[01]|[12]\d|0?[1-9])|(?:3[01]|[12]\d|0?[1-9])[-./](?:1[0-2]|0?[1-9])[-./](?:19|20)\d\d)(?![-./]?\p{Nd})/gu;

// Match a whole number before counting digits so a date-like fragment of an
// account number cannot slip through. A date that stands on its own is kept,
// even beside an amount.
export function redact(text) {
  const dates = [];
  return text.normalize('NFKC').replace(/\p{Cf}|\0/gu, '')
    // "@" with a space on both sides means "at", unless an address or UPI handle follows.
    .replace(/\S+(?:@\s*|\s*@(?=\S))\S+|\S+\s+@\s+(?=\S*\.\p{L}|(?:ok\p{L}+|ybl|ibl|axl|apl|paytm|upi)\b)\S+/giu, '[address]')
    .replace(/\b(?:[A-Z]{5}\p{Nd}{4}[A-Z]|[A-Z]{4}0[A-Z0-9]{6})\b/giu, '[number]')
    .replace(LONE_DATE, date => `\0${dates.push(date) - 1}\0`)
    .replace(/(?:\+|\()?\p{Nd}(?:[\s\p{Pd}().]*\p{Nd})+/gu,
      run => run.match(/\p{Nd}/gu).length >= 9 ? '[number]' : run)
    .replace(/\0(\d+)\0/g, (_, n) => dates[n]);
}

/** asOf is an ISO calendar date. Never guess a missing month, year, or day. */
export function parseIntake(text, asOf) {
  if (typeof text !== 'string' || !text.trim() || text.length > 4000) return [];
  const found = [];
  // A new reviewable incident can start after a conjunction. Leave plain
  // continuations like "and I filed a complaint with the bank" together.
  const parts = text.split(/[.!?;\n]+|(?:,\s*|\s+(?:and|also|plus|but)\s+)(?=(?:also\s+)?(?:i\s+(?:also\s+)?(?:have\s+)?(?:repaid|paid|settled|closed|sent|transferred|made|withdrew|(?:requested|filed|raised|lodged)\s+(?:(?:a|my|the)\s+)?(?:credit\s+(?:card|report)|card\s+closure|cibil))|(?:a\s+|my\s+|the\s+)?(?:home\s+loan|loan\b|mortgage|upi\b|imps\b|atm\b|property\b)))/i);
  // "I used an ATM. The cash was not dispensed." is one event told in two sentences.
  for (let k = 0; k < parts.length - 1; k++) {
    if (/\b(?:atm|imps)\b/i.test(parts[k]) && !WRONG.test(parts[k]) && !/\b(?:loan|mortgage|upi|report|property|papers|closure|cibil)\b/i.test(parts[k + 1])) {
      parts.splice(k, 2, parts[k] + ' ' + parts[k + 1]);
    }
  }
  for (const s of parts) {
    const { type, confidence } = predict(s);
    if (type === 'unsupported') continue;
    const date = parseDate(type==='report'?s.replace(/filed|complained/ig,'submitted'):s, asOf, type);
    const prev = found.at(-1);
    // Neighbouring sentences about one problem ("I repaid my loan. The papers are not back.") make one case.
    const upi = t => t === 'merchant' || t === 'transfer' || t === 'upi';
    if (prev && (prev.type === type || upi(prev.type) && upi(type) && (prev.type === 'upi' || type === 'upi')) &&
        (!date || !prev.date || prev.date === date)) {
      if (prev.type === 'upi' && type !== 'upi') Object.assign(prev,{type,confidence});
      prev.date ??= date;
    } else {
      found.push({type, date, confidence});
    }
  }
  return found;
}
