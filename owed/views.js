// The reference and activity screens are read-only projections of the desk.
// Filters are local to this page and never enter the URL or the activity log.
const searchIcon = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>';
const exitIcon = '<svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 15 15 5M6 5h9v9"/></svg>';

// This envelope is decorative. The button opens a timing calculator, never a filing form.
const illustration = `<svg class="ref-envelope" aria-hidden="true" viewBox="0 0 270 100" stroke-linejoin="round" stroke-linecap="round" fill="none">
  <defs>
    <pattern id="ref-hatch" patternUnits="userSpaceOnUse" width="3" height="3" patternTransform="rotate(35)"><path stroke="currentColor" stroke-width=".6" d="M0 0v3"/></pattern>
  </defs>
  <circle cx="160" cy="42" r="34" fill="#f6ca72" stroke="none"/>
  <g stroke="currentColor" opacity=".45" stroke-width=".9">
    ${Array.from({length:7},(_,i)=>`<path d="M${16+i*4} ${57+i*4}Q66 ${39+i*5} 94 ${60+i*4}T182 ${56+i*4}Q209 ${45+i*6} ${256-i*4} ${61+i*3}"/>`).join('')}
    <path d="M67 21q6-1 9 4 4-7 12-7m-9 16q4 0 7 2 3-4 8-4m110-2q6-2 11 2 3-6 11-6"/>
  </g>
  <g transform="translate(80 11) rotate(-6 56 42)" stroke="currentColor" stroke-width="1.35">
    <path d="M1 30 56 3l55 27v48H1Z" fill="var(--wash)"/>
    <path d="M1 30 56 3l55 27v48H1Z" fill="url(#ref-hatch)"/>
    <path d="M15 8h82v62H15Z" fill="var(--surface)"/>
    <path d="M25 18h25m-25 7h55m-55 7h48m-38 7h40" opacity=".65"/>
    <path d="M1 30 56 59l55-29v48H1Z" fill="var(--surface)"/>
    <path d="M1 78 56 47l55 31Z" fill="var(--wash)"/>
    <path d="m11 75 45-25 44 25Z" fill="url(#ref-hatch)" stroke="none"/>
    <circle cx="56" cy="54" r="10" fill="#f6ca72" stroke="#866529"/>
    <circle cx="56" cy="54" r="7" stroke="#866529" stroke-width=".8"/>
    <path d="m53 54 2 2 4-5" stroke="#59431b"/>
  </g>
</svg>`;

const rulesData = [
  ['merchant','UPI merchant payment','5 calendar days','₹100','For a domestic UPI payment, your account was debited and the shop received no confirmation. Allow five days after the transaction for reversal. A refund for a completed purchase is a separate issue.','Effective 15 Oct 2019 · Annex, row 4(b)',11693,'shop store QR'],
  ['arrows','UPI transfer','1 calendar day','₹100','For an eligible failed domestic UPI transfer, check who was affected. A beneficiary credit delay can entitle the recipient. An initiation delay can entitle the sender. If you sent money that came back late, ask your bank whether it pays you.','Effective 15 Oct 2019 · Annex, row 4(a)',11693,'person P2P'],
  ['wallet','ATM cash not given','5 calendar days','₹100','Your account was debited at an ATM in India but the cash did not come out. The bank should put the money back within five days, and pays you for each day after that.','Effective 15 Oct 2019 · Annex, row 1(a)',11693,'withdrawal'],
  ['arrows','IMPS transfer','1 calendar day','₹100','For a failed domestic IMPS transfer. A late credit can entitle the recipient and a late start at the sending bank can entitle the sender. If your money came back late, ask your bank whether it pays you.','Effective 15 Oct 2019 · Annex, row 3(a)',11693,'person'],
  ['house','Property documents','30 or 60 days','₹5,000','A commercial bank must release original documents after a home loan or other personal loan is fully repaid or settled. The bank must be responsible for the delay. Lost or damaged originals allow 60 days. Ask the lender to help obtain duplicates and cover the cost. Covers releases due from 1 December 2023.','Updated 1 Oct 2026 · ¶¶354–360',13140,'papers mortgage deed title'],
  ['wallet','Credit card closure','7 working days','₹500','Count from the later of the closure request and clearing dues. We skip Sundays, second and fourth Saturdays, 26 January, 15 August and 2 October. Other bank holidays can move the deadline later, so this estimate may be too high. Late days are calendar days. Card issuers that are not banks follow the same rule under a separate RBI direction.','Credit Cards Directions · ¶19',13155,'cancel close'],
  ['paper','Credit report correction','30 calendar days','₹100','For qualifying correction complaints filed with a lender or credit bureau. Count until the corrected report is sent. The total is shared across responsible institutions. Check for a credit within five working days after resolution.','Credit Information Reporting Directions · ¶35',13154,'CIBIL']
];

const searchTerms = text => text.toLowerCase().replaceAll(',','').trim();

export function rules({btn,icon,external,infoURL}) {
  const rows = rulesData.map(([glyph,title,time,rate,desc,when,id],i)=>{
    const url = id===11693 ? 'https://www.rbi.org.in/scripts/NotificationUser.aspx?Id=11693' :
      'https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id='+id;
    return `<details class="ref-row" data-rule-index="${i}">
      <summary class="ref-columns"><span class="ref-label"><span class="ref-glyph">${icon(glyph)}</span>${title}</span>
      <span class="ref-time">${time}</span><span class="ref-rate">${rate}<span class="ref-unit"> per late day</span></span>
      ${icon('chevron')}</summary>
      <div class="ref-detail"><p>${desc}</p>
      <div><small>${when}</small>${external(url,'Read RBI guidance'+exitIcon)}</div></div>
    </details>`;
  }).join('');
  return `<section class="ref-page" aria-labelledby="rules-title">
    <div class="ref-heading">
      <div><h1 id="rules-title">RBI rules</h1>
      <p>Compare the deadlines and daily rates behind your estimate. Open a row to check who qualifies.</p></div>
      <div class="ref-find">${searchIcon}<input type="search" aria-label="Search bank delay rules" aria-controls="delay-rules"
        placeholder="Search by delay or amount" autocomplete="off" maxlength="90" spellcheck="false">
        <button hidden type="button" data-clear-search aria-label="Clear search">${icon('close')}</button></div>
    </div>
    <div class="ref-layout">
      <div><section class="ref-ledger" aria-label="Compensation for bank delays" id="delay-rules">
        <div class="ref-columns ref-head"><span>Delay type</span><span>Time allowed</span><span>Per late day</span></div>
        ${rows}<p class="ref-zero" hidden>No delays match. Try “UPI”, “loan” or “card”.</p>
      </section>
      <p role="status" class="ref-count"></p>
      <p class="ref-source">${icon('book')}<span>Reserve Bank of India guidance checked 12–17 December 2026. Other delays, including card payments, Aadhaar Pay, NACH and wallet failures, have their own deadlines. Check current rules before filing.</span></p></div>
      <aside class="ref-aside" aria-labelledby="ombudsman">
        ${illustration}
        <h2 id="ombudsman">RBI Ombudsman</h2>
        <p>First complain to the institution and keep proof. Usually you can escalate after <strong>30 days</strong>. An unsatisfactory reply may allow earlier action.</p>
        <p>Check the filing window for each complaint. Other eligibility rules also apply.</p>
        ${btn(icon('date')+'Check dates','escalate','btn primary')}
        <small>Effective 1 Jul 2026 · Clause 10</small>
        ${external(infoURL,'Read RBI guidance'+exitIcon)}
      </aside>
    </div></section>`;
}

function updateSearch(input) {
  const root = input.closest('.ref-page');
  const query = searchTerms(input.value);
  const terms = query.split(/\s+/);
  let found = 0;
  root.querySelectorAll('[data-rule-index]').forEach(row=>{
    const [,title,time,rate,description,,,aliases] = rulesData[Number(row.dataset.ruleIndex)];
    const text = searchTerms([title,time,rate,description,aliases].join(' '));
    row.hidden = !terms.every(t=>text.includes(t));
    if (!row.hidden) found++;
  });
  root.querySelector('.ref-zero').hidden = found>0;
  root.querySelector('[data-clear-search]').hidden = !input.value;
  root.querySelector('.ref-count').textContent = query ? `${found} of ${rulesData.length} delay rules` : '';
}

// The log arrives newest first. Keep every label, timestamp and sanitized detail
// visible, even for checks truncated by the 100-event session limit.
function eventKind(label) {
  if (/^Permission |^One check approved/.test(label)) return 'permission';
  if (/^(Scripted step by |AI call by |Tool used by |Partner agent |Story sent |Own model |Default routing )/.test(label)) return 'agent';
  return 'case';
}

function eventIcon(label,kind) {
  if (/declined|stopped|unavailable|no matching/i.test(label)) return 'close';
  if (/approved|complete|record received|estimate updated/i.test(label)) return 'check';
  if (kind==='permission') return 'shield';
  if (kind==='agent') return 'activity';
  return 'paper';
}

function groupsFor(activity) {
  const groups = [];
  let current;
  for (const event of [...activity].reverse()) {
    // An interrupted check logs its final subtotal just before the stop event.
    if (event.label==='Check stopped' && groups.at(-1)?.events[0]?.label==='Estimate updated') {
      groups.at(-1).events.unshift(event);
      continue;
    }
    const manual = /^(Case added|Case removed|Case updated|Own model enabled|Default routing enabled)/.test(event.label);
    if (manual && current?.title==='Story review') current = null;
    if (event.label==='Bank check started' || /^Story sent /.test(event.label)) {
      current = {title:event.label==='Bank check started'?'Bank check':'Story review',events:[]};
      groups.push(current);
    } else if (!current) {
      current = {title:'Other activity',events:[]};
      groups.push(current);
    }
    current.events.unshift(event);
    if (/^(Estimate updated|Date changed during the check|Cases suggested by|Your model suggested no case)/.test(event.label) ||
        event.extra==='No estimate from this request') current = null;
  }
  return groups.reverse();
}

export function historyView(activity,{btn,icon,safe}) {
  const title = `<div class="ref-heading"><div><h1 id="log-title">Activity</h1>
    <p>Follow agent actions, permission choices and case updates in this tab. Reloading clears this history.</p></div>
    ${activity.length ? btn('Clear activity','clear','btn') : ''}</div>`;
  if (!activity.length) return `<section class="ref-page" aria-labelledby="log-title">${title}
    <div class="log-empty"><div class="log-seal"><img src="./seal.svg" alt="" width="92" height="92"></div>
    <h2>No activity yet</h2><p>Check demo records or add your own case to see the steps here.</p>
    ${btn('View overview','overview','btn primary')}</div></section>`;

  const categories = [['all','All events'],['permission','Permissions'],['agent','Agents'],['case','Cases']];
  const filters = categories.map(([kind,label])=>{
    const count = kind==='all' ? activity.length : activity.filter(e=>eventKind(e.label)===kind).length;
    return `<button type="button" data-filter="${kind}" aria-pressed="${kind==='all'}" aria-controls="event-log">
      ${label}<span>${count}</span></button>`;
  }).join('');
  const sections = groupsFor(activity).map(group=>`<section class="log-group">
    <h2>${group.title}<span>${safe(group.events.at(-1).time)}</span></h2>
    <ol>${group.events.map(({label,extra,time})=>{
      const kind = eventKind(label);
      const glyph = eventIcon(label,kind);
      return `<li data-kind="${kind}" data-glyph="${glyph}">
        <span class="log-dot">${icon(glyph)}</span>
        <div><strong>${safe(label)}</strong><span>${safe(extra)}</span></div>
        <span class="log-time">${safe(time)}</span>
      </li>`;
    }).join('')}</ol></section>`).join('');
  return `<section class="ref-page" aria-labelledby="log-title">${title}
    <div class="log-layout">
      <div class="log-toolbar">
        <div class="log-filter" role="group" aria-label="Filter activity">${filters}</div>
        <p class="log-privacy">${icon('shield')}<span>Only the latest 100 events appear here. Bank records and reference numbers stay out of this log.</span></p>
      </div>
      <div id="event-log"><div class="log-heading"><span role="status">${activity.length} ${activity.length===1?'event':'events'}</span>Newest first</div>
        ${sections}<p class="ref-zero" hidden>No matching activity in this tab.</p>
      </div>
    </div></section>`;
}

function filterLog(button) {
  const page = button.closest('.ref-page');
  const kind = button.dataset.filter;
  page.querySelectorAll('.log-filter button').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
  let count = 0;
  page.querySelectorAll('.log-group').forEach(group=>{
    let visible = 0;
    group.querySelectorAll('li[data-kind]').forEach(li=>{
      li.hidden = kind!=='all' && li.dataset.kind!==kind;
      if (!li.hidden) visible++;
    });
    group.hidden = !visible;
    count += visible;
  });
  page.querySelector('.ref-zero').hidden = count>0;
  page.querySelector('.log-heading [role=status]').textContent = count+(count===1?' event':' events');
}

if (typeof document!=='undefined') {
  document.addEventListener('input',event=>{
    if (event.target.matches('.ref-find input')) updateSearch(event.target);
  });
  document.addEventListener('click',event=>{
    const filter = event.target.closest('.log-filter [data-filter]');
    if (filter) filterLog(filter);
    const clear = event.target.closest('.ref-find [data-clear-search]');
    if (clear) {
      const input = clear.parentElement.querySelector('input');
      input.value = '';
      updateSearch(input);
      input.focus();
    }
  });
}
