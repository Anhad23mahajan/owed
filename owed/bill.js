// Estimate and reversible letter. Each record requires its bank's permission.
import { remainingCompensation } from './rules.js';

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
  idle: 'Permission needed',
  out: 'Outside this scenario',
  waiting: 'Waiting its turn.',
  knock: 'Waiting for your permission',
  sending: 'Sending a sealed record…',
  shown: 'Records received',
  partial: 'Some records received',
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
    ineligible: 'outside this rule', uncertain: 'needs more evidence'}[c.status];
  const on = s => shortDate(s, day);
  return {
    ...side, key: r.id, name, title: state ? `${name}: ${state}` : late,
    detail: `${first} ${on(r.date)}` + (c.dueDate ? `, ${then} ${on(c.dueDate)}` : '') + (r.resolved ? `, done ${on(r.resolved)}` : ''),
    note: isOld(c, day) ? OLD_NOTE : r.id === 'LOAN-3001' ? 'Assumes the bank caused the delay.' : r.type === 'card' && !notStarted(c) ? 'Estimate: other bank holidays may change it.' : '',
    days: c.status === 'eligible' ? c.daysLate : 0, rate: c.rate, paid: r.paid, amount: c.outstanding,
    shared: r.type === 'report', rule: RULE_NAMES[r.type]
  };
}

export const skippedLine = (ref, name, status, side) => ({
  ...side, key: ref, name, title: `${name}: ${SKIPPED[status] || 'could not be read'}`,
  detail: ref, days: 0, amount: null, skipped: true
});

// One letter for each bank that owes something. No account numbers.
export function lettersFor(lines, day) {
  const owed = lines.filter(l => l.amount > 0);
  if (!owed.length) return '';
  return [...new Set(owed.map(l => l.bankName))].map(bank => {
    const mine = owed.filter(l => l.bankName === bank);
    return `FICTIONAL EXAMPLE. DO NOT SEND.

To: The Grievance Officer, ${bank}
Subject: Compensation for ${mine.length > 1 ? 'delays' : 'a delay'}

As of ${fullDate(day)} my estimate of the compensation due to me is ${rupees(mine.reduce((s, l) => s + l.amount, 0))}.

${mine.map(l => `${l.name}: ${working(l.days, l)} = ${rupees(l.amount)}
${l.detail}.${l.note?' '+l.note:''}${l.shared?' This figure covers all responsible institutions together. Please credit only your share.':''}
RBI reference: ${l.rule}`).join('\n\n')}

My reference is [insert reference privately]. Please check this, credit any amount you are responsible for and send me a written reply with a tracking number.

Regards,
[Your name]`;
  }).join('\n\n----------\n\n');
}

function lineHTML(line) {
  const interactive = line.shown && Number.isInteger(line.caseIndex);
  const title = interactive
    ? `<button type="button" data-go="inspect" data-i="${line.caseIndex}" aria-label="${esc(line.title)}, view breakdown">${esc(line.title)} <svg aria-hidden="true" viewBox="0 0 16 16" stroke="currentColor" stroke-width="1.8" fill="none"><path d="m6 3 5 5-5 5"/></svg></button>`
    : `<span>${esc(line.title)}</span>`;
  return `<div class="bill-line ${line.bank}${line.skipped?' skipped':''}${line.shown?'':' waiting'}" data-line="${esc(line.key)}">
    <div class="bill-line-top">${title}<b class="bill-amount">${line.amount===null?'—':rupees(line.amount)}</b></div>
    <div class="bill-detail">${line.bankName?esc(line.bankName)+' · ':''}${esc(line.detail)}</div>
    ${line.days?`<div class="bill-math"><span class="bill-ticks" aria-hidden="true">${tally(line.days)}</span><span class="bill-working">${working(line.days,line)}</span></div>`:''}
    ${line.note?`<div class="bill-note">${esc(line.note)}</div>`:''}</div>`;
}

const labels={found:'Received',declined:'Declined','not-found':'No match',unavailable:'Unavailable'};
function bankHTML(side) {
  const found=side.refs.filter(([, , status])=>status==='found').length;
  const state=side.state==='partial'?`${found} of ${side.refs.length} records received`:STATUS[side.state];
  return `<section class="bill-bank ${side.bank}" data-state="${side.state}" aria-label="${side.name}">
    <img class="bank-art" src="./stamp-${side.bank}.svg" alt="" width="62" height="50">
    <div class="bank-info"><h3>${side.name}</h3>
      <ul>${side.refs.map(([title,ref,status])=>`<li>${esc(title)} <span>·</span> <small>${esc(ref)}${status&&side.state==='partial'?' · '+(labels[status]||'Unavailable'):''}</small></li>`).join('')||`<li>${side.about}</li>`}</ul>
      <p class="bill-status" aria-live="polite">${state}</p>
    </div>
    <a class="link" rel="noreferrer" target="_blank" href="${esc(side.url)}" aria-label="View statement for ${side.name}"><span>Statement</span><svg viewBox="0 0 16 16" aria-hidden="true" stroke="currentColor" fill="none" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12 12 4M4 4h8v8"/></svg></a>
  </section>`;
}
function pendingRows(sides){
  return sides?.flatMap(side=>side.refs.map(([name,ref])=>`<div class="bill-pending" data-pending="${esc(ref)}">
    <span>${esc(name)}<small>${side.name} · ${esc(ref)}</small></span><b>—</b></div>`)).join('')||'';
}

const printerIcon='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6zM16 11.5h2"/></svg>';
const mailIcon='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="m3 6 9 7 9-7"/></svg>';

function toolbar({letter,back,running,measured,sides,lines}) {
  if(running)return '<div class="bill-controls"><span class="working-label">Checking records</span><button type="button" class="btn" data-go="stop">End check</button></div>';
  if(!measured&&!letter)return '';
  const payable=lines.filter(line=>line.amount>0);
  const multiple=(sides?new Set(payable.map(line=>line.bankName)).size:payable.length)>1;
  const view=`View ${sides?'sample':'draft'} letter${multiple?'s':''}`;
  return `<div class="bill-controls">${letter?`<button type="button" class="btn primary" data-go="flip" data-view="${view}" aria-pressed="${Boolean(back)}">${mailIcon}<span>${back?'Back to bill':view}</span></button>
      <button type="button" class="btn" data-go="billcopy"${back?'':' hidden'}>Copy letter${multiple?'s':''}</button>`:'<span class="working-label">Your estimate</span>'}
      <button type="button" class="btn paper-print" data-go="print" title="Print or save as PDF" aria-label="Print or save as PDF">${printerIcon}<span>Print</span></button></div>`;
}

// The printer is decorative. Only verified records contribute a numeric total.
export function stageHTML({day,sides,lines,total,note,stamp,letter,flipped,running,intro='',tools='',source='made-up records'}) {
  const back=Boolean(flipped&&letter);
  const measured=lines.some(l=>l.shown&&!l.skipped&&l.amount!=null);
  const partial=lines.some(l=>l.skipped||l.amount==null);
  const awaiting=!lines.length;
  const status=running?'Checking':awaiting?'Pending':!measured?'Unverified':partial?'Partial':'Checked';
  const hint=running?'Reviewing approved records…':awaiting?'Allow a bank to add its records.':measured?partial?'Only verified amounts are included.':'Estimate from '+source+'. Nothing has been filed.':'No verified amount yet. Review the cases below.';
  return `<section class="bill-stage${!sides?' solo':''}${!awaiting&&!running?' finished':''}${running?' running':''}" aria-label="Compensation overview">
    <div class="desk-left">${intro}
    ${sides?`<div class="banks-block"><div class="section"><h2>Demo banks</h2>${tools}</div>
      <div class="bank-pair">${sides.map(bankHTML).join('')}</div></div>`:''}</div>
    <div class="bill-wrap" aria-label="Your bill">
      ${toolbar({letter,back,running,measured,sides,lines})}
      <div class="printer">
        <div class="casing" aria-hidden="true"><span class="lamp"></span><i></i><b></b></div>
        <div class="bill-paper">
          <div class="bill-face front${stamp==='thump'?' shake':''}"${back?' hidden':''}>
            <div class="bill-kicker"><span>${sides?'Sample bill':'Personal bill'}</span><span>${fullDate(day)}</span></div>
            <div class="bill-head"><img src="./press-bank.svg" alt="" width="210" height="78">
              <div class="bill-to">Compensation bill</div>
              <div class="bill-sub">${sides?'Billed to your bank':'Based on your dates'}</div>
            </div>
            <hr class="bill-rule">
            <div class="bill-kicker columns"><span>Case</span><span>Estimate</span></div>
            <div class="bill-lines">${lines.length?lines.map(lineHTML).join(''):pendingRows(sides)}</div>
            <hr class="bill-rule">
            <div class="bill-total-row"><span>Estimated total</span><strong class="bill-total">${measured?rupees(total):'—'}</strong></div>
            ${note?`<p class="bill-detail">${esc(note)}</p>`:''}
            <div class="bill-foot">${stamp?`<span class="bill-stamp ${stamp}" aria-hidden="true">OWED</span>`:`<span class="bill-state">${status}</span>`}<p>${hint}</p></div>
            <div class="ticket-id" aria-hidden="true"><span></span>OWED &nbsp; / &nbsp; ${sides?'DEMO':'LOCAL'} &nbsp; / &nbsp; INR</div>
          </div>
          <div class="bill-face letter"${back?'':' hidden'}><div class="bill-kicker"><span>${sides?'Sample letters':'Draft letters'}</span><span>${fullDate(day)}</span></div>
            <div class="bill-letter" role="region" tabindex="0" aria-label="Review the draft letters">${esc(letter)}</div>
          </div>
        </div>
      </div>
      ${awaiting&&!running?'<img src="./rupee.svg" width="98" height="99" class="coin" alt="">':''}
    </div>
  </section>`;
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
  box.querySelector(`[data-pending="${CSS.escape(line.key)}"]`)?.remove();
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
      {duration: 360, easing: 'ease-in-out'}).finished;
  } finally {
    slip.remove();
  }
}

// Reveals a line already on the bill, counts its late days up and returns the
// new total. The page can be redrawn during a check, so look things up each time.
export async function printLine(line, before) {
  const row = () => document.querySelector(`.bill-line[data-line="${CSS.escape(line.key)}"]`);
  const total = value => {
    const el=document.querySelector('.bill-total');
    if(!el || el.textContent===rupees(value))return;
    el.textContent=rupees(value);
    if(!calm())el.animate?.([{transform:'translateY(.1em)',opacity:.64},{transform:'none',opacity:1}],{duration:100});
  };
  line.shown = true;
  row()?.classList.remove('waiting');
  row()?.classList.add('print');
  const steps = calm() ? 0 : Math.min(line.days, 30);
  for (let i = 1; i <= steps; i++) {
    const days = Math.round(line.days * i / steps);
    const value = i === steps ? line.amount : remainingCompensation(days, line.rate, line.paid);
    const el = row();
    if (!el) break;
    el.querySelector('.bill-ticks').textContent = tally(days);
    el.querySelector('.bill-working').textContent = working(days, line);
    el.querySelector('.bill-amount').textContent = rupees(value);
    total(before + value);
    await pause(Math.max(30, Math.min(110, 560 / steps)));
  }
  await pause(steps ? 70 : 100);
  if (!line.skipped && line.amount != null) total(before + line.amount);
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
  const control=document.querySelector('[data-go="flip"]');
  control.setAttribute('aria-pressed',String(flipped));
  control.querySelector('span').textContent = flipped ? 'Back to bill' : control.dataset.view;
  const copy=document.querySelector('[data-go="billcopy"]');
  copy.hidden=!flipped;
  copy.textContent=control.dataset.view.endsWith('letters')?'Copy letters':'Copy letter';
  document.querySelector('.bill-letter').scrollTop=0;
  const panel=document.querySelector('.bill-wrap');
  if(panel.getBoundingClientRect().top<0)panel.scrollIntoView({block:'start',behavior:calm()?'auto':'smooth'});
}
