// The demo result as a paper bill to "your bank": the two banks on either
// side, the bill in the middle and the letters on its back. Everything shown
// comes from records the visitor allowed. Nothing is filed or sent.

export const RULE_NAMES = {
  merchant: 'Circular of 20 September 2019 on failed transactions, annex row 4(b)',
  transfer: 'Circular of 20 September 2019 on failed transactions, annex row 4(a)',
  atm: 'Circular of 20 September 2019 on failed transactions, annex row 1(a)',
  imps: 'Circular of 20 September 2019 on failed transactions, annex row 3(a)',
  papers: 'Responsible Business Conduct Directions 2025, paragraphs 354 to 360',
  card: 'Credit Cards and Debit Cards Directions 2025, paragraph 19',
  report: 'Credit Information Reporting Directions 2025, paragraph 35'
};

// [title when money is due, plain name, what happened first, what was due]
const TYPES = {
  merchant: ['Your UPI refund is late', 'UPI shop payment', 'Debited', 'due back'],
  transfer: ['Your UPI transfer is late', 'UPI transfer', 'Debited', 'due back'],
  atm: ['Your ATM money is late', 'ATM cash withdrawal', 'Debited', 'due back'],
  imps: ['Your IMPS transfer is late', 'IMPS transfer', 'Debited', 'due back'],
  papers: ['Your home papers are late', 'Property documents', 'Loan repaid', 'papers due'],
  card: ['Your card closure is late', 'Credit card closure', 'Closure asked', 'due'],
  report: ['Your credit report fix is late', 'Credit report correction', 'Complaint filed', 'due']
};

const STATUS = {
  idle: 'Has your record. Owed has not asked yet.',
  out: 'Not part of this scenario.',
  waiting: 'Waiting its turn.',
  knock: 'Knock knock. Please answer the permission card.',
  sending: 'Sending a sealed record…',
  shown: 'Shown once. Door closed.',
  declined: 'You said no. Nothing was shared.',
  'not-found': 'No record with that reference.',
  unavailable: 'Could not be reached. Nothing was added.',
  model: 'The AI model failed. Nothing was added.',
  timeout: 'Ran out of time before this bank. Nothing was added.',
  stopped: 'You stopped the check. Nothing was added.',
  bankslow: 'Their site took too long. Nothing was added.'
};
// A failed model is not the bank's fault, so the bank card says so.
export const modelFailed = code => code === 'PROVIDER' || code === 'LIMIT';

const SKIPPED = {declined: 'you said no', 'not-found': 'no record found', stopped: 'check stopped'};

// A card closure clock cannot start while dues are unpaid.
export const notStarted = c => c.record.type === 'card' && c.record.outstandingDues > 0 && c.status === 'ineligible' &&
  c.record.eligible !== false && c.record.date >= '2022-07-01';
// Old claims can run into time limits, so say so instead of only adding them up.
export const OLD_NOTE = 'More than a year old. Time limits may apply, so act soon.';
export const isOld = (c, day) => c.outstanding !== 0 && Date.parse(day) - Date.parse(c.record.date) > 365 * 86400000;

const esc = s => String(s ?? '').replace(/[&<>"']/g, k => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[k]));
const rupees = n => '₹' + n.toLocaleString('en-IN');
const dayText = (s, options) => new Date(s + 'T00:00:00Z').toLocaleDateString('en-GB', {timeZone: 'UTC', day: 'numeric', month: 'short', ...options});
const fullDate = s => dayText(s, {year: 'numeric'});
// The year is shown only when it differs from the year on the bill.
const shortDate = (s, day) => dayText(s, s.slice(0, 4) === day.slice(0, 4) ? {} : {year: 'numeric'});

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const pause = ms => new Promise(done => setTimeout(done, calm() ? 0 : ms));

// One stroke for each late day, in fives. Long delays are cut off at thirty.
const tally = n => Array.from({length: Math.min(n, 30)}, (_, i) => (i + 1) % 5 ? '|' : '| ').join('') + (n > 30 ? '+' + (n - 30) : '');
const working = (days, line) => `${days} day${days === 1 ? '' : 's'} late × ${rupees(line.rate)}` + (line.paid ? `, less ${rupees(line.paid)} already paid` : '');

// c is a record with its calculation, as the case cards use it.
export function lineFor(c, day, side) {
  const r = c.record;
  const [late, name, first, then] = r.payee === 'beneficiary'
    ? ['Money sent to you is late', (r.type === 'imps' ? 'IMPS' : 'UPI') + ' transfer to you', 'Sent', 'due']
    : TYPES[r.type];
  const state = notStarted(c) ? 'starts when dues are paid' : {paid: 'already compensated', 'on-time': r.resolved ? 'done in time' : 'still within time',
    ineligible: 'outside this rule', uncertain: 'needs one more fact'}[c.status];
  const on = s => shortDate(s, day);
  return {
    ...side, key: r.id, name, title: state ? `${name}: ${state}` : late,
    detail: `${first} ${on(r.date)}` + (c.dueDate ? `, ${then} ${on(c.dueDate)}` : '') + (r.resolved ? `, done ${on(r.resolved)}` : ''),
    note: isOld(c, day) ? OLD_NOTE : r.id === 'LOAN-3001' ? 'Assumes the bank caused the delay.' : r.type === 'card' && !notStarted(c) ? 'Estimate: other bank holidays may change it.' : '',
    days: c.status === 'eligible' ? c.daysLate : 0, rate: c.rate, paid: r.paid, amount: c.outstanding,
    rule: RULE_NAMES[r.type]
  };
}

export const skippedLine = (ref, name, status, side) => ({
  ...side, key: ref, name, title: `${name}: ${SKIPPED[status] || 'could not be read'}`,
  detail: ref, days: 0, amount: 0, skipped: true
});

// One letter for each bank that owes something. No account numbers.
export function lettersFor(lines, day) {
  const owed = lines.filter(l => l.amount > 0);
  if (!owed.length) return '';
  return 'FICTIONAL EXAMPLE. DO NOT SEND.\n\n' + [...new Set(owed.map(l => l.bankName))].map(bank => {
    const mine = owed.filter(l => l.bankName === bank);
    return `To: The Grievance Officer, ${bank}
Subject: Compensation for ${mine.length > 1 ? 'delays' : 'a delay'}

As of ${fullDate(day)} my estimate of the compensation due to me is ${rupees(mine.reduce((s, l) => s + l.amount, 0))}.

${mine.map(l => `${l.name}: ${working(l.days, l)} = ${rupees(l.amount)}
${l.detail}.
RBI reference: ${l.rule}`).join('\n\n')}

My reference is [insert reference privately]. Please check this, credit any amount due and send me a written reply with a tracking number.

Regards,
[Your name]`;
  }).join('\n\n----------\n\n');
}

function lineHTML(line) {
  return `<div class="bill-line ${line.bank}${line.skipped ? ' skipped' : ''}${line.shown ? '' : ' waiting'}" data-line="${esc(line.key)}">
<div class="bill-line-top"><span>${esc(line.title)}</span><b class="bill-amount">${line.amount === null ? '—' : rupees(line.amount)}</b></div>
<div class="bill-detail">${line.bankName ? esc(line.bankName) + ' · ' : ''}${esc(line.detail)}</div>
${line.days ? `<div class="bill-ticks" aria-hidden="true">${tally(line.days)}</div><div class="bill-working">${working(line.days, line)}</div>` : ''}
${line.note ? `<div class="bill-detail">${esc(line.note)}</div>` : ''}</div>`;
}

function bankHTML(side) {
  return `<section class="bill-bank ${side.bank}" data-state="${side.state}" aria-label="${side.name}">
<div class="bill-bank-top"><h3>${side.name}</h3><small>Fictional bank · ${side.about}</small></div>
<div class="bill-bank-body"><p class="bill-status" aria-live="polite">${STATUS[side.state]}</p>
${side.refs.length ? `<ul>${side.refs.map(([title, ref]) => `<li><span>${title}</span><code>${esc(ref)}</code></li>`).join('')}</ul>` : ''}
<a class="link" rel="noreferrer" target="_blank" href="${esc(side.url)}">View statement</a></div></section>`;
}

// sides is null for the visitor's own cases: the bill then stands alone.
export function stageHTML({day, sides, lines, total, note, stamp, letter, flipped, running, source = 'made-up records'}) {
  const back = flipped && letter;
  return `<section class="bill-stage${sides ? '' : ' solo'}" aria-label="Your bill">${sides ? bankHTML(sides[0]) : ''}
<div class="bill-wrap"><div class="bill-paper">
<div class="bill-face front${stamp === 'thump' ? ' shake' : ''}"${back ? ' hidden' : ''}>
<div class="bill-kicker">BILL TO</div><div class="bill-to">YOUR BANK</div>
<div class="bill-kicker">${fullDate(day)} · ESTIMATE</div>
<hr class="bill-rule">
<div class="bill-lines">${lines.length ? lines.map(lineHTML).join('') : '<p class="bill-empty">Nothing on the bill yet. Each bank asks you before it shows a record.</p>'}</div>
<hr class="bill-rule">
<div class="bill-total-row"><span>OWED TO YOU</span><strong class="bill-total">${rupees(total)}</strong></div>
${note ? `<p class="bill-detail">${note}</p>` : ''}
<div class="bill-foot">${stamp ? `<span class="bill-stamp ${stamp}" aria-hidden="true">OWED</span>` : ''}
<p>Terms and conditions apply. Yours, this time. An estimate from RBI rules on ${source}. Nothing is filed or sent.</p></div>
</div>
<div class="bill-face letter"${back ? '' : ' hidden'}><div class="bill-letter">${esc(letter)}</div></div>
</div>
<div class="bill-controls">${running ? '<button type="button" class="btn" data-go="stop">End check</button>' : `
<button type="button" class="btn" data-go="flip"${letter ? '' : ' disabled'}>${back ? 'Turn back to the bill' : 'Turn over: my letter'}</button>
<button type="button" class="btn" data-go="billcopy"${back ? '' : ' hidden'}>Copy letter</button>`}
</div></div>${sides ? bankHTML(sides[1]) : ''}</section>`;
}

// Changes one bank card while a check is running.
export function showBank(bank, state) {
  const card = document.querySelector(`.bill-bank.${bank}`);
  if (!card) return;
  card.dataset.state = state;
  card.querySelector('.bill-status').textContent = STATUS[state];
}

export function addLine(line) {
  const box = document.querySelector('.bill-lines');
  if (!box) return;
  box.querySelector('.bill-empty')?.remove();
  box.insertAdjacentHTML('beforeend', lineHTML(line));
}

// A sealed slip travels from the bank card to the bill.
export async function flySlip(bank) {
  const from = document.querySelector(`.bill-bank.${bank}`), to = document.querySelector('.bill-lines');
  if (calm() || !from || !to) return;
  const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
  const slip = document.createElement('div');
  slip.className = 'bill-slip';
  slip.setAttribute('aria-hidden', 'true');
  slip.innerHTML = 'SEALED RECORD<small>private, never shown to the AI model</small>';
  slip.style.left = a.left + 16 + 'px';
  slip.style.top = a.top + 64 + 'px';
  document.body.append(slip);
  const end = `translate(${b.left - a.left + 40}px, ${b.bottom - a.top - 90}px)`;
  try {
    await slip.animate([{transform: 'none'}, {transform: end + ' rotate(-4deg)', offset: .8}, {transform: end + ' scale(.25)', opacity: 0}],
      {duration: 600, easing: 'ease-in-out'}).finished;
  } finally {
    slip.remove();
  }
}

// Reveals a line already on the bill, counts its late days up and returns the
// new total. The page can be redrawn during a check, so look things up each time.
export async function printLine(line, before) {
  const row = () => document.querySelector(`.bill-line[data-line="${CSS.escape(line.key)}"]`);
  const total = value => { const el = document.querySelector('.bill-total'); if (el) el.textContent = rupees(value); };
  line.shown = true;
  row()?.classList.remove('waiting');
  row()?.classList.add('print');
  const steps = calm() ? 0 : Math.min(line.days, 30);
  for (let i = 1; i <= steps; i++) {
    const days = Math.round(line.days * i / steps);
    const value = i === steps ? line.amount : Math.min(line.amount, days * line.rate);
    const el = row();
    if (!el) break;
    el.querySelector('.bill-ticks').textContent = tally(days);
    el.querySelector('.bill-working').textContent = working(days, line);
    el.querySelector('.bill-amount').textContent = rupees(value);
    total(before + value);
    await pause(Math.max(30, Math.min(160, 900 / steps)));
  }
  await pause(steps ? 100 : 180);
  total(before + (line.amount || 0));
  return before + (line.amount || 0);
}

export function turnBill(flipped) {
  const front = document.querySelector('.bill-face.front'), letter = document.querySelector('.bill-face.letter');
  if (!front || !letter) return;
  // The stamp lands once. Turning the bill over must not replay it.
  front.classList.remove('shake');
  front.querySelector('.bill-stamp')?.classList.replace('thump', 'still');
  front.hidden = flipped;
  letter.hidden = !flipped;
  const face = flipped ? letter : front;
  face.classList.remove('turn');
  void face.offsetWidth;
  face.classList.add('turn');
  document.querySelector('[data-go="flip"]').textContent = flipped ? 'Turn back to the bill' : 'Turn over: my letter';
  document.querySelector('[data-go="billcopy"]').hidden = !flipped;
}
