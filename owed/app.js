import { calculate, escalation } from './rules.js';
import { parseIntake, redact } from './intake.js';
import { fromBank } from './evidence.js';
import { queryBanks, readStory } from './case-runner.js';
import { installTour } from './tour.js';
import { RULE_NAMES, OLD_NOTE, isOld, notStarted, stageHTML, lineFor, skippedLine, lettersFor, showBank, addLine, flySlip, printLine, turnBill, pause, calm, modelFailed } from './bill.js';

const icons = {
  play:'<circle cx="12" cy="12" r="9.5"/><path d="M10 8.5v7l5.5-3.5z" fill="currentColor" stroke-width="1"/>',
  settings:'<circle cx="12" cy="12" r="3"/><path d="m10 2-.7 2.6-2 .9L5 4.4l-2.6 4L4.2 10v3.5L2.4 15l2.4 4 2.5-.7 2 1 .7 2.7h4l.7-2.7 2-1 2.5.7 2.4-4-1.8-1.5V10l1.8-1.6-2.6-4-2.3 1.1-2-.9L14 2z"/>',
  help:'<circle cx="12" cy="12" r="9.3"/><path d="M9 9a3 3 0 0 1 6 .4c0 2.1-3 2-3 4m0 3.5v.1"/>',
  info:'<circle cx="12" cy="12" r="9.3"/><path d="M12 11v5m0-9v.1"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  date:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  user:'<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a6 6 0 0 1 6-5h4a6 6 0 0 1 6 5v2"/>',
  lab:'<path d="M9 3h6m-5 0v6L4 19q-.7 2 2 2h12q2.7 0 2-2L14 9V3M8 14h8"/>',
  shield:'<path d="M12 2c3 2.5 6 3.5 9 4v5c0 6-5 9.4-9 11-4-1.6-9-5-9-11V6q5-.8 9-4z"/><path d="m8 12 3 3 5-6"/>',
  wallet:'<rect x="3" y="6" width="18" height="14" rx="3"/><path d="m4 7 12-4q2-.3 2 3m3 5h-5a2 2 0 0 0 0 4h5"/>',
  paper:'<path d="M6 3h9l5 5v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM14 3v6h6M8 13h8m-8 4h5"/>',
  house:'<path d="M2 10 12 2l10 8M5 8v12h14V8M10 20v-7h4v7"/>',
  merchant:'<path d="M4 8V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2M2 12h20M9 8h6M9 16h6"/>',
  arrows:'<path d="M3 7h17l-4.5-4.5M21 17H4l4.5 4.5"/>',
  chevron:'<path d="m9 6 6 6-6 6"/>',
  clock:'<circle cx="12" cy="12" r="9.5"/><path d="M12 6v6l4 2"/>',
  check:'<path d="m5 12 4 4 10-10"/>',
  bank:'<path d="M2 9h20L12 3 2 9Zm3 3v6m5-6v6m4-6v6m5-6v6M2 21h20"/>',
  switch:'<path d="M3 7h3m4 0h11M3 17h11m4 0h3"/><circle cx="8" cy="7" r="2.3"/><circle cx="16" cy="17" r="2.3"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  list:'<path d="M9 6h12M9 12h12M9 18h12M3 6h1m-1 6h1m-1 6h1"/>',
  refresh:'<path d="M21 4v6h-6M3 20v-6h6m-6-5a9 9 0 0 1 16-3l2 4M3 14l2 4a9 9 0 0 0 16-3"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="1.3"/><rect x="14" y="3" width="7" height="7" rx="1.3"/><rect x="3" y="14" width="7" height="7" rx="1.3"/><rect x="14" y="14" width="7" height="7" rx="1.3"/>',
  book:'<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/>',
  activity:'<path d="M2 12h5l3-9 4 18 3-9h5"/>',
  copy:'<rect x="8" y="8" width="13" height="13" rx="3"/><path d="M4 16q-2 0-2-3V5q0-3 3-3h8q3 0 3 3"/>'
};
// A password box makes browsers offer to save the key, so mask a text box where CSS can.
const KEY_FIELD=CSS.supports('-webkit-text-security','disc')?'type="text" class="secret"':'type="password"';
const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
const $=s=>document.querySelector(s);
const main=$('#main'),dialog=$('#dialog'),inside=$('#inside');
const rupees=n=>n===null?'Pending':'₹'+n.toLocaleString('en-IN');
const date=s=>s?new Date(s+'T00:00:00Z').toLocaleDateString('en-GB',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'}):'Pending';
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date());
const safe=s=>String(s??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
const external=(url,name)=>`<a class="link" rel="noreferrer" href="${safe(url)}" target="_blank">${name}</a>`;
const btn=(label,action,cls='btn',attrs='')=>`<button type="button" class="${cls}" data-go="${action}" ${attrs}>${label}</button>`;
const banks={one:'https://owed-bank-one.pages.dev',two:'https://owed-bank-two.pages.dev'};
const bankNames={one:'Demo Bank One',two:'Demo Bank Two'};
const kinds={
 payment:['one','UPI payment','PAY','arrows','Check when a failed payment should have been reversed.'],
 loan:['two','Property documents','LOAN','house','Check the return deadline after a home loan is repaid.'],
 card:['one','Credit card closure','CARD','wallet','Estimate the delay after card dues have been cleared.'],
 report:['two','Credit report correction','CR','paper','Check when the corrected credit report should have arrived.']
};
const standard={payment_ref:'PAY-1001',loan_ref:'LOAN-3001'};
const scenarios={
 standard:['Payment and property papers',standard],
 all:['All four cases',{...standard,card_ref:'CARD-2001',report_ref:'CR-4001'}],
 payment:['Shop payment only',{payment_ref:'PAY-1001'}],
 person:['Money sent to you',{payment_ref:'PAY-1004'}],
 lost:['Lost documents',{loan_ref:'LOAN-3002'}],
 unknown:['Unconfirmed cause',{loan_ref:'LOAN-3003'}],
 reversed:['Payment reversed late',{payment_ref:'PAY-1002'}],
 paid:['Partly compensated',{payment_ref:'PAY-1003'}],
 custom:['Choose references',{}]
};
const types={merchant:'UPI merchant payment',transfer:'UPI transfer',atm:'ATM cash not given',imps:'IMPS transfer',papers:'Property documents',card:'Credit card closure',report:'Credit report correction'};
const subjects={merchant:'UPI merchant payment',transfer:'UPI transfer',atm:'ATM cash withdrawal',imps:'IMPS transfer',papers:'property documents',card:'credit card closure',report:'credit report correction'};
const labels={
 merchant:['payment','Debited','Reversed','Reversal'],
 transfer:['payment','Debited','Reversed or credited','Resolution'],
 atm:['payment','Debited','Reversed','Reversal'],
 imps:['payment','Debited','Reversed or credited','Resolution'],
 papers:['loan','Repaid','Papers returned','Documents'],
 card:['card','Requested','Card closed','Closure'],
 report:['report','Filed','Corrected report sent','Correction']
};
// For money on its way to the visitor, the first date is when the other person sent it.
const startLabel=r=>r.payee==='beneficiary'?'Sent':labels[r.type][1];
const infoURL='https://www.rbi.org.in/commonman/english/scripts/FAQs.aspx?Id=3407';
let refs={...standard},scenario='standard', mode='demo', selected=0, verified=[], report=null, provider=null, busy=false;
let personal=[], activity=[], edit=-1, queue=[], queueNote='', reading=null, answerConsent, timer;
let funded=false, fundingOrigin, stopper=null;
// The demo bill: `live` holds what has arrived while a check is running.
let live=null, flipped=false, thump=false, printing=Promise.resolve();
const routerReady=fetch('./agent-manifest.json').then(r=>r.json()).then(({llm_router:r})=>{
 funded=Boolean(r.publisher_funded && !r.mock);
 if(funded)fundingOrigin=new URL(r.base_url).origin;
}).catch(()=>{});
const sample=()=>mode==='demo';
let reviewedOn;
const asOf=()=>sample()&&reviewedOn?reviewedOn:today();
const records=()=>sample()?verified:personal;
const checked=()=>records().map(record=>({record,...calculate(record,asOf())}));
const ago=(day,n)=>new Date(Date.parse(day)-86400000*n).toISOString().slice(0,10);
const heading=(title,right='',sub='')=>`<div class="title"><div><h1>${title}</h1>${sub?`<p class="lede">${sub}</p>`:''}</div>${right}</div>`;
const mark=(name,variant='')=>`<span class="mark ${variant}">${icon(name)}</span>`;
const facts=rows=>`<dl>${rows.map(([k,v])=>`<div class="fact"><dt>${k}</dt><dd>${safe(v)}</dd></div>`).join('')}</dl>`;
const notice=(s,action='',tone='')=>`<div class="notice ${tone}">${icon(tone==='good'?'shield':'info')}<span>${s}</span>${action}</div>`;
function log(label,extra){activity.unshift({label,extra,time:new Date().toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit',second:'2-digit'})});activity.length=Math.min(100,activity.length)}
function toast(message){clearTimeout(timer);$('#toast').hidden=false;$('#toast').textContent=message;timer=setTimeout(()=>$('#toast').hidden=true,4100)}
function open(title,html){
 inside.innerHTML=`<div class="dialog-top"><h2 id="dialog-title" tabindex="-1">${title}</h2>${btn(icon('close'),'close','close','aria-label="Close"')}</div>${html}<div class="error" role="alert" id="error"></div>`;
 if(!dialog.open)dialog.showModal();else $('#dialog-title').focus();
 dialog.scrollTop=0;
}
function close(){reading?.abort();reading=null;dialog.close();delete dialog.dataset.bank;inside.replaceChildren();if(answerConsent){answerConsent(false);answerConsent=null}}
dialog.oncancel=e=>{e.preventDefault();close()};
// A drag that starts inside the box, such as selecting letter text, must not close it.
let pressedOutside=false;
dialog.addEventListener('pointerdown',e=>pressedOutside=e.target===dialog);
dialog.addEventListener('click',e=>{if(e.target===dialog&&pressedOutside&&e.detail<2)close();pressedOutside=false});
document.querySelectorAll('[data-icon]').forEach(n=>n.outerHTML=icon(n.dataset.icon));
document.querySelectorAll('nav a').forEach((n,i)=>n.innerHTML=icon(['grid','book','activity'][i])+n.innerHTML);

function card(c,i,demo,through){
 const r=c.record, [kind,,,state]=labels[r.type], [key,,,glyph]=kinds[kind], start=startLabel(r);
 const openCase=c.status==='eligible',uncertain=c.status==='uncertain';
 const days=(Date.parse(r.resolved||through)-Date.parse(r.date))/86400000;
 const allowed=c.dueDate?(Date.parse(c.dueDate)-Date.parse(r.date))/86400000:0;
 const badge=notStarted(c)?'Not started':openCase?`${c.daysLate} day${c.daysLate!==1?'s':''} late`:{'paid':'Paid','on-time':r.resolved?'On time':'Within time','ineligible':'Excluded','uncertain':'Needs review'}[c.status];
 const formula=notStarted(c)?'Starts when dues are paid':uncertain?'More evidence needed':c.status==='ineligible'?'Outside this rule':c.status==='paid'?'Compensation received':c.daysLate?`${c.daysLate} day${c.daysLate===1?'':'s'} × ${rupees(c.rate)}${r.paid?' less '+rupees(r.paid):''}`:r.type==='card'?'7 working days':`${allowed}-day allowance`;
 const ratio=allowed?Math.min(100,100*(days>allowed?allowed/days:days/allowed)):0;
 const desc=isOld(c,through)?OLD_NOTE:r.id==='LOAN-3001'?'Sample assumes the bank caused the delay.':r.id==='PAY-1004'?'Sent to you. Late-credit pay goes to the receiver.':r.type==='card'?'Estimate only. Other bank holidays may change the deadline.':r.type==='papers'&&r.fault==='unknown'?'Bank responsibility needs confirmation.':'';
 return `<article class="card">
 <div class="case-head">${mark(glyph,key==='two'?'violet':'')}<div class="name"><h3>${types[r.type]}</h3><div class="tiny">${demo?bankNames[key]+' · '+safe(r.id):'Self-reported'}</div></div>
 <span class="tag ${openCase?'':uncertain||c.status==='ineligible'?'gray':'good'}">${icon(openCase?'clock':uncertain||c.status==='ineligible'?'info':'check')}${badge}</span></div>
 <div class="detail"><span class="money">${rupees(c.outstanding)}</span><small>${formula}</small></div>
 <div class="track ${key==='two'?'violet':''} ${openCase?'':'off'}" aria-hidden="true"><b style="width:${ratio}%"></b></div>
 <div class="line"><span>${start} ${date(r.date)}</span><span>${c.dueDate?'Due '+date(c.dueDate):'Awaiting cleared dues'}</span></div>
 ${desc?`<div class="tiny caveat">${desc}</div>`:''}
 <div class="case-foot"><div class="row"><span class="tiny">${icon('clock')}${state} ${r.resolutionKnown===false?'unknown':r.resolved?'complete':'pending'}</span>${btn('View breakdown'+icon('chevron'),'detail','link',`data-i="${i}" aria-label="View breakdown for ${types[r.type]}"`)}</div></div></article>`;
}
// What went wrong with the model, in words that say what to do next.
function modelError(status=report?.httpStatus,limit=Object.values(report?.errors??{}).includes('LIMIT'),own=report?.own){
 if(!own)return limit?'The free model has reached its limit. Retry later or use your own model.':'The model did not complete the check. Review agent settings.';
 if(status===429)return 'Your model provider says its limit is reached (error 429). Wait a minute or pick a smaller model.';
 if(status===401||status===403)return `Your model provider rejected the key (error ${status}). Check it in Agent settings.`;
 if(status===404)return 'Your provider has no model or address like that (error 404). Check Agent settings.';
 if(status>=500)return `Your model provider had a problem (error ${status}). Try again shortly.`;
 if(status)return `Your model provider refused the request (error ${status}). Check the key and model name in Agent settings.`;
 return 'Your model provider gave no usable reply. Check the address: it must be OpenAI-compatible and allow requests from browsers.';
}
function missing(kind){
 const [key,title,,glyph,desc]=kinds[kind];
 const status=report?.statuses[kind],error=report?.errors[kind];
 const why=modelFailed(error)?modelError():
 error==='CANCELLED'?'You stopped the check before this record arrived.':
 error==='BANK_TIMEOUT'?'The bank’s site took too long to answer. Try again in a moment.':
 error==='TIMEOUT'?(provider?'The check ran out of time. A faster model in Agent settings may help.':'The check timed out. Try the bank again.'):
 status==='declined'?'You declined this check. No record was requested.':
 status==='not-found'?'No match for this reference. Check the sample statement.':
 report?'The record was unavailable. Check the bank and try again.':desc;
 return `<article class="card waiting"><div class="case-head">${mark(glyph,key==='two'?'violet':'')}
 <div class="name"><h3>${title}</h3><div class="tiny">${bankNames[key]} · ${safe(refs[kind+'_ref'])}</div></div>
 <span class="tag gray">${report?'Skipped':busy?'Checking':'Sample'}</span></div><p>${why}</p>
 <div class="case-foot"><div class="row"><span class="tiny">${icon('shield')}${report?'Excluded from total':'Permission required'}</span>${external(statementURL(key,refs),'View statement'+icon('chevron'))}</div></div></article>`;
}
const bankAbout={one:'UPI and cards',two:'Home loans and credit reports'};
// The bank page shows the sample named after "#". It stays in the browser.
const statementURL=(bank,chosen)=>{const ref=chosen[bank==='one'?'payment_ref':'loan_ref'];return banks[bank]+'/'+(ref?'#'+encodeURIComponent(ref):'')};
const side=kind=>({bank:kinds[kind][0],bankName:bankNames[kinds[kind][0]]});
const billLine=(c,day)=>lineFor(c,day,side(labels[c.record.type][0]));
const gapLine=(kind,status)=>skippedLine(refs[kind+'_ref'],kinds[kind][1],status,side(kind));
// The two banks and the bill, drawn from the same records as the case cards.
function bill(list,skipped,day,tourPage){
 const running=!tourPage&&live, shown=tourPage?standard:refs;
 const lines=running?live.lines:[
  ...list.map(c=>({...billLine(c,day),shown:true})),
  ...(report&&!tourPage?skipped.map(k=>({...gapLine(k,report.errors[k]==='CANCELLED'?'stopped':report.statuses[k]),shown:true})):[])
 ].sort((a,b)=>a.bank.localeCompare(b.bank));
 const total=running?live.total:list.reduce((s,c)=>s+(c.outstanding??0),0);
 const unsure=running?0:list.filter(c=>c.outstanding===null).length;
 const sides=['one','two'].map(bank=>{
  const mine=Object.keys(kinds).filter(k=>kinds[k][0]===bank&&shown[k+'_ref']);
  const got=k=>report?.statuses[k];
  const state=!mine.length?'out':running?live.banks[bank]:!report||tourPage?'idle':
   ['declined','not-found'].find(s=>mine.some(k=>got(k)===s))||(mine.every(k=>got(k)==='found')?'shown':mine.some(k=>report.errors[k]==='CANCELLED')?'stopped':mine.some(k=>report.errors[k]==='BANK_TIMEOUT')?'bankslow':mine.some(k=>report.errors[k]==='TIMEOUT')?'timeout':mine.some(k=>modelFailed(report.errors[k]))?'model':'unavailable');
  return {bank,name:bankNames[bank],about:bankAbout[bank],state,url:statementURL(bank,shown),refs:mine.map(k=>[kinds[k][1],shown[k+'_ref']])};
 });
 return stageHTML({day,sides,lines,total,flipped,running:Boolean(running),
  note:unsure?`${unsure} case${unsure===1?' needs':'s need'} one more fact and ${unsure===1?'is':'are'} not added.`:'',
  stamp:running||!total?null:thump?'thump':'still',
  letter:running?'':lettersFor(lines,day)});
}
// The visitor's own cases on the same bill, with one letter for each on the back.
function ownBill(list,day){
 const lines=list.map(c=>({...lineFor(c,day,{bank:'mine',bankName:''}),shown:true}));
 const unsure=list.filter(c=>c.outstanding===null).length;
 const total=list.reduce((s,c)=>s+(c.outstanding??0),0);
 return stageHTML({day,sides:null,lines,total,flipped,source:'your dates',
  note:unsure?`${unsure} case${unsure===1?' needs':'s need'} one more fact and ${unsure===1?'is':'are'} not added.`:'',
  stamp:total?'still':null,
  letter:list.filter(c=>c.outstanding>0).map(c=>draftLetter(c,false,day)).join('\n\n----------\n\n')});
}
function overview(tourPage){
 const demo=tourPage ? tourPage==='demo' : sample(), through=tourPage?today():asOf();
 const example=[
  {id:'PAY-1001',type:'merchant',date:ago(through,9),resolved:null,paid:0,eligible:true},
  {id:'LOAN-3001',type:'papers',date:ago(through,40),resolved:null,fault:'bank',lost:false,paid:0,eligible:true}
 ];
 const list=tourPage ? (demo?example:[]).map(record=>({record,...calculate(record,through)})) : checked();
 const pending=demo&&!list.length;
 const skipped=demo&&!tourPage?Object.keys(kinds).filter(k=>refs[k+'_ref']&&!list.some(c=>labels[c.record.type][0]===k)):[];
 const total=list.reduce((s,c)=>s+(c.outstanding??0),0);
 const uncertain=list.filter(c=>c.outstanding===null).length;
 const toggle=`<div class="toggle" role="group" aria-label="Case source">${btn(icon('lab')+'Demo cases','demo','',`aria-pressed="${demo}"`)}${btn(icon('user')+'My cases','personal','',`aria-pressed="${!demo}"`)}</div>`;
 const dataTitle=demo?tourPage?'Tour example':report?list.length+' of '+(list.length+skipped.length)+' records checked':'Fictional records':'Entered by you';
 const summary=pending?(busy?'Checking…':report?'No records':'Check bank delays'):uncertain===list.length&&uncertain?'Needs review':rupees(total);
 const heroButton=demo?btn(icon(report?'refresh':'shield')+(busy?'Checking records…':report&&!tourPage?'Check again':'Check what they owe me'),'check','btn',(busy?'disabled ':'')+'data-agent-check="start"')+(busy&&!tourPage?btn('End check','stop','btn stop'):''):btn(icon('plus')+'Add a case','add');
 const failed=report?Object.values(report.errors).some(modelFailed):false;
 const tools=demo?btn(icon('switch')+'Change scenario','scenario','btn',busy?'disabled':''):btn(icon('paper')+'Describe a delay','describe');
 let msg='';
 if(demo){
   msg=!report||tourPage?notice('<strong>Demo mode.</strong> You choose which fictional banks can share their sample records. '+(provider?'The agents run on your own model.':funded?'The agents run on a free AI model.':'The agents follow a script, with no AI model, unless you add your own key in Agent settings.'),btn('Start guided tour','tour','link')):
   skipped.length?notice('<strong>Incomplete check.</strong> '+(failed?safe(modelError()):'Only records received with permission can contribute to this estimate.'),btn('View activity','activity','link'),'warn'):
   notice('<strong>Records checked.</strong> Open a breakdown to see the calculation and next steps.',btn('View activity','activity','link'),'good');
 }
 if(demo&&!tourPage&&report?.draftText&&Object.keys(report.draftText).length)msg+=notice('Your drafts are ready. Open an eligible case and select “Review draft”.');
 if(uncertain)msg=notice('Cases that need more evidence are excluded. Open the breakdown to see what’s missing.','','warn')+msg;
 const cases=list.length||(demo&&report)?`<div class="grid">${list.map((c,i)=>card(c,i,demo,through)).join('')}${skipped.map(missing).join('')}</div>`:
  demo?'<p>The breakdown of each case appears here after the check.</p>':
  `<div class="panel empty">${mark('paper','blue')}<h3>Check a bank delay</h3><p>Add dates by hand or describe what happened. Your cases stay in this tab until you reload or close it.</p>${btn('Describe what happened','describe','btn light')}</div>`;
 return heading(demo?'Your bank charges you for being late. <em>Now here is their bill.</em>':'Compensation overview',toggle,
   demo?'In India, RBI rules make banks pay you for some delays: failed UPI, IMPS and ATM transactions, loan papers, card closure and credit report fixes. Owed adds it up.':'Your own dates, worked out against RBI delay rules.')+
 `<section class="hero"><img class="scene" src="./scene.svg" alt=""><div class="hero-body">
 <div class="hero-label">Estimated compensation ${btn(icon('info'),'estimate','','aria-label="About this estimate"')}</div>
 <div class="total ${summary.length>12?'lead':''}" aria-live="polite">${summary}</div>
 <div class="meta">${icon('date')}<span>As of ${date(through)}</span><b></b><span>${dataTitle}</span></div>${heroButton}
 </div></section>${demo?bill(list,skipped,through,tourPage):list.length?ownBill(list,through):''}
 <div class="section"><h2>${demo?'Demo cases':'My cases'} ${list.length?`<span class="count">${list.length}</span>`:''}</h2>${tools}</div>`+
 cases+msg;
}
function rules(){
 const items=[
 ['arrows','UPI merchant payment','5 calendar days','₹100 per late day','For a domestic UPI payment, your account was debited and the shop received no confirmation. Allow five days after the transaction for reversal. A refund for a completed purchase is a separate issue.','Effective 15 Oct 2019 · Annex, row 4(b)',11693],
 ['wallet','UPI transfer','1 calendar day','₹100 per late day','For an eligible failed domestic UPI transfer, check who was affected. A beneficiary credit delay can entitle the recipient. An initiation delay can entitle the sender. If you sent money that came back late, ask your bank whether it pays you.','Effective 15 Oct 2019 · Annex, row 4(a)',11693],
 ['wallet','ATM cash not given','5 calendar days','₹100 per late day','Your account was debited at an ATM in India but the cash did not come out. The bank should put the money back within five days, and pays you for each day after that.','Effective 15 Oct 2019 · Annex, row 1(a)',11693],
 ['arrows','IMPS transfer','1 calendar day','₹100 per late day','For a failed domestic IMPS transfer. A late credit can entitle the recipient and a late start at the sending bank can entitle the sender. If your money came back late, ask your bank whether it pays you.','Effective 15 Oct 2019 · Annex, row 3(a)',11693],
 ['house','Property documents','30 or 60 days','₹5,000 per late day','A commercial bank must release original documents after a home loan or other personal loan is fully repaid or settled. The bank must be responsible for the delay. Lost or damaged originals allow 60 days. Ask the lender to help obtain duplicates and cover the cost. Covers releases due from 1 December 2023.','Updated 1 Oct 2026 · ¶¶354–360',13140],
 ['wallet','Credit card closure','7 working days','₹500 per late day','Count from the later of the closure request and clearing dues. We skip Sundays, second and fourth Saturdays, 26 January, 15 August and 2 October. Other bank holidays can move the deadline later, so this estimate may be too high. Late days are calendar days. Card issuers that are not banks follow the same rule under a separate RBI direction.','Credit Cards Directions · ¶19',13155],
 ['paper','Credit report correction','30 calendar days','₹100 per late day','For qualifying correction complaints filed with a lender or credit bureau. Count until the corrected report is sent. The total is shared across responsible institutions. Check for a credit within five working days after resolution.','Credit Information Reporting Directions · ¶35',13154],
 ['paper','RBI Ombudsman','Usually 30 days','See filing window','First complain to the institution and keep proof. An unsatisfactory reply may allow earlier escalation. Other eligibility requirements also apply. Check the timing for each complaint separately.','Effective 1 Jul 2026 · Clause 10',0]];
 return heading('RBI rules')+`<p class="intro">How the Reserve Bank of India’s delay rules apply to our estimates. Sources last checked 12–17 December 2026. Other delay types, such as card payments, Aadhaar Pay, NACH and wallet failures, have their own deadlines. Check current rules before filing.</p><div class="grid">${items.map(([ico,title,time,rate,desc,when,id])=>`<article class="panel rule" style="margin:0">${mark(ico,'blue')}<h3>${title}</h3><p>${desc}</p><div class="row"><strong>${time}</strong><strong>${rate}</strong></div><p class="muted">${when}</p><div class="row">${external(id===11693?'https://www.rbi.org.in/scripts/NotificationUser.aspx?Id=11693':id?'https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id='+id:infoURL,'Read RBI guidance')}${!id?btn('Check dates','escalate','link'):''}</div></article>`).join('')}</div>`;
}
function historyView(){
 return heading('Activity',activity.length?btn('Clear activity','clear'):'')+'<p class="intro">What the agents did and what you allowed, in this tab. References and records are never listed. These entries clear on reload.</p>'+
 (activity.length?`<div class="panel activity">${activity.map(e=>`<div class="fact">${mark('activity','blue')}<div><strong>${safe(e.label)}</strong><div class="tiny">${safe(e.extra)}</div></div><time>${safe(e.time)}</time></div>`).join('')}</div>`:`<div class="panel empty">${mark('activity','blue')}<h3>No activity yet</h3><p>Check bank records or add a case to start a timeline.</p>${btn('View overview','overview','btn primary')}</div>`);
}
function render(tourPage){
 const route=tourPage ? '#'+tourPage : location.hash;
 const page=['#rules','#activity'].includes(route)?route:'#overview';
 document.querySelectorAll('nav a').forEach(a=>{const on=a.hash===page;a.classList.toggle('active',on);if(on)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
 main.innerHTML=page==='#rules'?rules():page==='#activity'?historyView():overview(tourPage);
 // The stamp lands only on the first drawing after a check.
 if(page==='#overview')thump=false;
}
window.addEventListener('pagehide',()=>{
 stopper?.abort();
 provider=null;personal=[];verified=[];queue=[];report=null;activity=[];reviewedOn=null;live=null;flipped=false;
 if(dialog.open)close();
 render();
});
const guide=installTour({render, isBusy:()=>busy||dialog.open});
// Going Back while a bank is asking stops the check instead of answering for the visitor.
window.addEventListener('hashchange',()=>{guide.stop(false);if(answerConsent)stopCheck();close();render();window.scrollTo(0,0)});


const select=(name,label,options,value)=>`<label>${label}<select name="${name}" required>${Object.entries(options).map(([key,v])=>`<option value="${safe(key)}" ${key===value?'selected':''}>${v}</option>`).join('')}</select></label>`;
const dateField=(name,title,value,required=true)=>`<label>${title}<input type="date" min="2000-01-01" max="${today()}" value="${safe(value)}" name="${name}" ${required?'required':''}></label>`;
const end=(label='Save case',prev='',attrs='')=>`<div class="navact">${prev}<button class="btn primary" ${attrs}>${label}</button></div>`;
const steps=(...args)=>`<div class="navact">${args.join('')}</div>`;
function scenarioView(){
 open('Choose a demo scenario',`<p>Use the fictional references below. Leave a field empty to skip it. Sample dates move with today in India.</p>
 <form id="scenarioForm">${select('scenario','Scenario',Object.fromEntries(Object.entries(scenarios).map(([k,v])=>[k,v[0]])),scenario)}
 ${['one','two'].map(bank=>`<div class="row"><h3>${bankNames[bank]}</h3>${external(banks[bank]+'/','View statement')}</div>
 <div class="pair">${Object.entries(kinds).filter(([,v])=>v[0]===bank).map(([k,[,title,pfx]])=>`<label>${title}<input type="text" maxlength="9" placeholder="${pfx}-####" pattern="${pfx}-[0-9]{4}" name="${k}_ref" autocomplete="off" value="${safe(refs[k+'_ref'])}"></label>`).join('')}</div>`).join('')}
 <div class="subtle" id="scene-info"></div>
 <label><input type="checkbox" name="draft"> Prepare a private draft for each eligible result</label>${end('Check records',btn('Cancel','close'))}</form>`);
 const form=$('#scenarioForm'), sc=form.elements.scenario;
 const describe=()=>{$('#scene-info').textContent={
  standard:'The sample assumes the bank caused the document delay.',
  lost:'The originals were lost. The longer deadline applies.',
  unknown:'The reason for the delay is missing. Review responsibility in the breakdown.',
  person:'Another person sent you ₹600 by UPI and it has not reached you. Pay for a late credit goes to the receiver.',
  all:'The demo assumes bank responsibility for LOAN-3001. Card dates are estimates.'
 }[sc.value]||'Only fictional references are accepted. Do not enter any personal details.'};
 sc.onchange=()=>{
  for(const input of form.querySelectorAll('input[type=text]'))input.value=scenarios[sc.value][1][input.name]||'';
  describe();
 };
 form.oninput=e=>{if(e.target.type==='text'){e.target.value=e.target.value.toUpperCase();sc.value='custom';describe()}};
 describe();
}
async function consent({bank,name,origin,cases}){
 // Let the last record land on the bill, then let this bank knock.
 const check=stopper?.signal;
 await printing;
 if(check?.aborted)return false;
 if(live){live.banks[bank]='knock';showBank(bank,'knock')}
 await pause(450);
 if(!busy||check?.aborted)return false;
 return new Promise(resolve=>{
  answerConsent=resolve;
  open('Allow '+safe(name)+'?',`<p>Owed will load this fictional bank’s agent in your browser for one check.</p>
  <div class="subtle"><strong>${safe(origin)}</strong></div>
  ${facts(cases.map(k=>[kinds[k][1],refs[k+'_ref']]))}
  <p>Only the displayed references go to this bank. ${provider?'Your selected model receives the agent instructions.':funded?'The free model receives the agent instructions.':'This check uses local routing without an external model.'} No personal cases or API keys go to the bank.</p>
  ${steps(btn('Decline','decline'),btn(icon('shield')+'Allow once','allow','btn primary'))}`);
  dialog.dataset.bank=bank;
  // Start on the title, so a second press of Enter cannot answer for the visitor.
  $('#dialog-title').focus();
 });
}
// Stopping keeps only what the visitor already allowed and received.
function stopCheck(){stopper?.abort();if(answerConsent)close()}
async function bankCheck(requestDraft=false){
 if(busy)return;
 verified=[];report=null;busy=true;reviewedOn=today();flipped=false;stopper=new AbortController();
 const own=Boolean(provider),{signal}=stopper;
 live={banks:{one:'waiting',two:'waiting'},lines:[],total:0};printing=Promise.resolve();
 render();
 $('.bill-stage')?.scrollIntoView({behavior:calm()?'auto':'smooth',block:'start'});
 const move=(bank,state)=>{if(live){live.banks[bank]=state;showBank(bank,state)}};
 // Lines print one after another, in the order their records arrive.
 const print=(line,sealed)=>{
  const run=live;
  if(!run)return;
  run.lines.push(line);addLine(line);
  printing=printing.then(async()=>{
   if(sealed){await flySlip(line.bank);move(line.bank,'shown')}
   run.total=await printLine(line,run.total);
  }).catch(()=>{line.shown=true});
 };
 const onRecord=(kind,row)=>{
  try{
   const [record]=fromBank({[kind+'_record']:row},refs);
   print({...billLine({record,...calculate(record,reviewedOn)},reviewedOn),shown:false},true);
  }catch{/* A record that cannot be read is left off the bill. */}
 };
 await routerReady;
 log('Bank check started',provider?provider.model+' at '+new URL(provider.baseUrl).host:funded?'Free model':'Scripted agents, no AI model');
 const messages={consent:'Permission requested',approved:'One check approved',declined:'Permission declined',reading:'Checking records',found:'Record received','not-found':'No matching record',unavailable:'Record unavailable',calculating:'Calculating compensation',done:'Review complete'};
 try{
  const draftComplaint=requestDraft?rows=>{
    const letters={};
    for(const r of fromBank(rows,refs)){
     const c={record:r,...calculate(r,reviewedOn)};
     if(c.outstanding>0)letters[r.id]=draftLetter(c,true,reviewedOn);
    }
    return letters;
  }:undefined;
  const result=await queryBanks({refs,provider,consent,draftComplaint,onRecord,signal,onEvent:e=>{
    if(messages[e.type])log(messages[e.type],[bankNames[e.bank],kinds[e.case]?.[1]].filter(Boolean).join(' · ')||'In this browser');
    if(e.type==='model')log((e.mock?'Scripted step by ':'AI call by ')+e.agent,e.mock?'No AI model, a script in this browser':e.model+' at '+e.host);
    if(e.type==='tool')log('Tool used by '+e.agent,e.tool);
    if(e.type==='fetch')log('Partner agent loaded','https://'+e.host);
    if(e.type==='approved')move(e.bank,'sending');
    if(['declined','not-found','unavailable'].includes(e.type)){
     const stopped=e.code==='CANCELLED';
     move(e.bank,stopped?'stopped':e.code==='BANK_TIMEOUT'?'bankslow':e.code==='TIMEOUT'?'timeout':modelFailed(e.code)?'model':e.type);
     print({...gapLine(e.case,stopped?'stopped':e.type),shown:false},false);
    }
    if(location.hash==='#activity')render();
  },calculate:rows=>{
    const results=fromBank(rows,refs).map(r=>calculate(r,reviewedOn));
    return results.length+' records reviewed. See the local breakdown for eligibility, estimates and next steps.';
  }});
  await printing;
  report={...result,own};
  if(result.draftText)log('Private drafts prepared',Object.keys(result.draftText).length+' eligible cases · Open a breakdown to review');
  verified=fromBank(result.records,refs).filter(r=>{
    try{calculate(r,reviewedOn);return true}catch{return false}
  });
  log('Estimate updated',verified.length+' of '+Object.keys(refs).length+' records checked');
  if(Object.values(result.errors).includes('CANCELLED')){log('Check stopped','By you');toast('Check stopped.')}
  else if(Object.values(result.errors).some(modelFailed))toast(modelError());
 }catch(err){
   verified=[];
   const code=signal.aborted?'CANCELLED':err.code||'UNAVAILABLE';
   report={own,statuses:{},errors:Object.fromEntries(Object.keys(kinds).map(k=>[k,code]))};
   const reason=code==='PROVIDER'?'Check model settings.':code==='LIMIT'?'Free model limit reached.':code==='CANCELLED'?'Check stopped.':'Could not verify bank records.';
   toast(reason);log(reason,'No estimate from this request');
 }finally{
  if(answerConsent)close();
  await printing;
  busy=false;live=null;stopper=null;thump=true;render();
  // Keep keyboard users where they started the check.
  if(document.activeElement===document.body)$('.hero [data-agent-check="start"]')?.focus({preventScroll:true});
 }
}
function showDetail(){
 const c=checked()[selected],r=c.record,p=r.type==='papers',pending=c.outstanding===null;
 const [kind,,reversal]=labels[r.type], start=startLabel(r);
 const info=[[start,date(r.date)]];
 if(r.principal)info.push([r.payee==='beneficiary'?'Amount sent to you (excluded)':'Original debit (excluded)',rupees(r.principal)]);
 if(r.type==='card')info.push(['Dues cleared',r.duesCleared?date(r.duesCleared):r.outstandingDues?'Still due':'No dues at request'],['Outstanding dues',rupees(r.outstandingDues)]);
 const allowed=(Date.parse(c.dueDate)-Date.parse(r.date))/86400000;
 info.push(['Allowed time',r.type==='card'?'7 working days':allowed+(allowed===1?' calendar day':' calendar days')],['Deadline',c.dueDate?date(c.dueDate):'After dues clear'],[reversal,r.resolutionKnown===false?'Unknown':date(r.resolved)]);
 if(r.resolutionKnown!==false)info.push(['Calculated through',date(r.resolved||asOf())]);
 if(p)info.push(['Responsibility',r.id==='LOAN-3001'?'Bank (sample assumption)':{bank:'Bank',unknown:'Unconfirmed',other:'Outside bank'}[r.fault]],['Lost or damaged',r.lost?'Yes':'No']);
 if(r.type==='transfer'||r.type==='imps')info.push(['Compensation recipient',{beneficiary:'You, the receiver',sender:'You, the sender'}[r.payee]||'Unconfirmed']);
 if(!pending&&c.status!=='ineligible')info.push([c.daysLate+(c.daysLate===1?' late day × ':' late days × ')+rupees(c.rate),rupees(c.gross)],['Compensation paid',rupees(r.paid)]);
 open(types[r.type],`<div class="tiny" style="margin-bottom:14px">${sample()?bankNames[kinds[kind][0]]+' · '+safe(r.id):'Self-reported dates'}</div>
 <div class="total-sm"><div class="tiny">Estimated outstanding</div><div class="money">${rupees(c.outstanding)}</div><p>${safe(c.reason)}</p></div>
 ${isOld(c,asOf())?notice(OLD_NOTE,'','warn'):''}
 ${facts(info)}
 <h3>Next step</h3><p>${safe(c.next)}</p>
 ${p&&sample()&&r.id!=='LOAN-3001'?btn('Review responsibility','responsibility','btn light full'):''}
 <div class="row">${external(c.source,'View RBI rule')}${btn('Ombudsman timing','escalate','link')}</div>
 ${steps(...(sample()?[]:[btn('Delete','remove','btn red'),btn('Edit case','edit')]),c.outstanding>0||pending?btn(pending?'Request evidence':sample()&&report?.draftText?.[r.id]?'Review draft':'Draft complaint','draft','btn primary'):'')}`);
}
function draftLetter(c,demo,day){
 const r=c.record;
 const subject=subjects[r.type],unknown=c.outstanding===null;
 if(!unknown&&c.outstanding<=0)return;
 const amount=unknown?'Please confirm the relevant dates, the cause of the delay and any compensation already paid.':
  `I estimate ${rupees(c.outstanding)} in outstanding compensation as of ${date(day)}, allowing for ${rupees(r.paid)} in recorded compensation. Please review eligibility and credit any amount due.`;
 const event={merchant:'a merchant payment',transfer:r.payee==='beneficiary'?'a UPI transfer sent to me':'a UPI transfer',atm:'an ATM cash withdrawal',imps:r.payee==='beneficiary'?'an IMPS transfer sent to me':'an IMPS transfer',papers:'a loan repaid',card:'a card closure requested',report:'a report correction complaint filed'}[r.type];
 return `${demo?'FICTIONAL EXAMPLE — DO NOT SEND\n\n':''}Subject: ${unknown?'Request for information on':'Review of'} ${subject} delay

Dear Grievance Officer,

I am writing about ${event} on ${date(r.date)}. My reference is [insert reference privately].

${r.resolved?'The case was resolved on '+date(r.resolved)+'. ':r.resolutionKnown===false?'':'I have no record of resolution as of '+date(day)+'. '}${amount}

RBI reference: ${RULE_NAMES[r.type]}, ${c.source}

Please acknowledge this ${unknown?'request':'complaint'} and provide a tracking number and a written response.

Regards,
[Your name]`;
}
function showDraft(){
 const c=checked()[selected],r=c.record,unknown=c.outstanding===null;
 const prepared=sample()&&report?.draftText?.[r.id];
 const letter=prepared||draftLetter(c,sample(),asOf());
 if(!letter)return;
 open(unknown?'Request for evidence':'Complaint draft',`<p>Review the dates before use. Nothing has been filed. Keep proof of receipt if you submit a complaint.</p><textarea id="draft" rows="12" aria-label="Editable letter" spellcheck="false">${safe(letter)}</textarea>${steps(btn('Back','detail'),btn(icon('copy')+'Copy draft','copy','btn primary'))}`);
}
function escalationView(){
 open('Ombudsman timing',`<p>Start only after the bank receives your complaint. Keep proof. This check covers timing under the 2026 scheme, subject to other filing requirements.</p>
 <form id="ombForm">${dateField('received','Bank received complaint','')}
 <label>Applicable response period in days<input name="wait" type="number" min="30" max="3650" value="30" required><small>Use a longer deadline if RBI, NPCI or card network rules require it.</small></label>
 ${select('result','Bank response',{none:'No reply',unsatisfied:'Unsatisfactory reply',resolved:'Resolved'},'none')}
 <div id="reply" hidden>${dateField('reply','Last communication','',false)}</div>
 <div id="timing" aria-live="polite"></div>
 ${end('Check timing',external(infoURL,'Read RBI criteria'))}</form>`);
 const el=$('#ombForm');
 el.oninput=()=>{$('#reply').hidden=el.elements.result.value==='none';el.elements.reply.required=!$('#reply').hidden;$('#timing').innerHTML=''};
}
function personalForm(r={},index=-1){
 edit=index;
 open(index>=0?'Edit case':queue.length?'Review this case':'Add a case',`${queueNote&&queue.length?notice(safe(queueNote)):''}<p>Only enter dates and amounts. This stays in memory in this tab.</p>
 <form id="caseForm">${select('type','Type of delay',{'':'Select a case',...types},types[r.type]?r.type:'')}
 <div id="fields"></div>
 ${dateField('date','Start date',r.date)}
 ${select('resolution','Outcome',{'':'Choose one',pending:'Still unresolved',done:'Resolved on a known date',unknown:'I’m not sure'},index<0?'':r.resolutionKnown===false?'unknown':r.resolved?'done':'pending')}
 <div id="resolution-date">${dateField('resolved','Resolved on',r.resolved,false)}</div>
 ${select('payment','Delay compensation already received',{'':'Choose one',none:'None',paid:'I know the amount',unknown:'I’m not sure'},index<0?'':r.compensationKnown===false?'unknown':r.paid?'paid':'none')}
 <label id="paid-field">Amount credited (₹)<input type="number" name="paid" min="1" step="1" max="99999999" value="${r.paid||''}"><small>Exclude the original transaction amount.</small></label>
 ${end(queue.length>1?'Save and review next':'Save case',btn('Cancel','close'))}</form>`);
 const el=$('#caseForm').elements;
 const tri={'unknown':'I’m not sure',yes:'Yes',no:'No'};
 const value=x=>x===true?'yes':x===false?'no':'unknown';
 function sync(){
   for(const [id,input,active] of [['resolution-date',el.resolved,el.resolution.value==='done'],['paid-field',el.paid,el.payment.value==='paid'],['dues-date',el.cleared,el.dues?.value==='cleared'],['dues-amount',el.balance,el.dues?.value==='due']]){
    if(!input)continue;
    $('#'+id).hidden=!active;input.required=active;input.disabled=!active;
   }
 }
 (el.type.onchange=()=>{
  const type=el.type.value,same=r.type===type;
  const q={merchant:'Was your account debited without confirmation at the shop, for reasons outside your control?',atm:'Was your account debited without the ATM giving you the cash, for reasons outside your control?',imps:'Was your account debited without the beneficiary receiving the IMPS transfer, for reasons outside your control?',transfer:'Was the account debited without the beneficiary receiving the transfer, for reasons outside your control?',papers:'Was it a home loan or other personal loan from a commercial bank, now fully repaid or settled?',card:'Did you request closure of a credit card with the issuer?',report:'Is this a complaint to a lender or credit bureau about wrong credit information? Answer No if it is only about your score, or is already before a court or consumer commission.'}[type];
  let fields=q?select('eligible',q,tri,same?value(r.eligible):'unknown'):'';
  if(type==='papers')fields+=select('fault','Who caused the delay?',{unknown:'Reason unknown',bank:'Bank',other:'Outside bank control'},same?r.fault:'unknown')+select('lost','Were originals lost or damaged?',{'':'Choose one',no:'No',yes:'Yes'},same&&typeof r.lost==='boolean'?value(r.lost):'');
  const domestic={merchant:'Was this a domestic UPI transaction in India?',transfer:'Was this a domestic UPI transaction in India?',atm:'Was it an ATM in India, using an Indian account?',imps:'Was this a domestic IMPS transfer within India?'}[type];
  if(domestic)fields+=select('domestic',domestic,tri,same?value(r.domestic):'unknown');
  if(type==='transfer'||type==='imps')fields+=select('payee','Which delay applies to you?',{unknown:'I need to check who qualifies',sender:'Sender — late initiation by originating bank',beneficiary:'Recipient — late beneficiary credit'},same?r.payee:'unknown');
  if(type==='card')fields+=select('dues','Card dues',{'':'Choose one',clear:'No dues when I requested closure',cleared:'Dues paid on a known date',due:'I still have outstanding dues'},!same||index<0?'':r.outstandingDues?'due':r.duesCleared?'cleared':'clear')+
  `<div id="dues-date">${dateField('cleared','Dues cleared on',r.duesCleared,false)}</div><label id="dues-amount">Outstanding dues (₹)<input name="balance" type="number" min="1" step="1" max="99999999" value="${r.outstandingDues||''}"></label>`;
  $('#fields').innerHTML=fields;
  el.date.parentElement.firstChild.textContent=({papers:'Loan fully repaid',report:'Complaint first filed',card:'Closure requested'})[type]||'Transaction date';
  el.resolved.parentElement.firstChild.textContent=(labels[type]?.[2]||'Resolved')+' on';
  sync();
 })();
 $('#caseForm').addEventListener('change',sync);
}
function describe(text=''){
 const how=provider?'Your own model reads this, through the story-reader agent. Long numbers and email or UPI addresses are hidden before it is sent.':'A small language classifier on this device suggests the case type and date. With your own model in Agent settings, the model reads it instead.';
 open('Describe a delay',`<p>${how} Review every field before saving. Leave out personal or banking identifiers.</p>
 <form id="intakeForm"><label>What happened?<textarea rows="5" maxlength="1200" name="text" required placeholder="My UPI payment to a shop failed 9 days ago. I paid off my home loan 40 days ago and I’m waiting for the papers.">${safe(text)}</textarea></label>
 ${end(provider?'Read my story':'Review details',btn('Try an example','try','link'))}</form>`);
}
const NO_CASE='Try describing a failed UPI, IMPS or ATM transaction, card closure, report complaint or late loan documents, or enter dates by hand.';
function review(cases,note){queue=cases;queueNote=note;personalForm(queue[0])}
// The visitor's own model reads the words. If it cannot, the on-device reader does.
async function readWithModel(text){
 const own=provider,stop=new AbortController();reading=stop;
 const at=own.model+' at '+new URL(own.baseUrl).host;
 open('Reading your story',`<p>Your model, <strong>${safe(at)}</strong>, is reading it. Nothing is saved until you check each case.</p>${steps(btn('Cancel','close'))}`);
 log('Story sent to your model',at);
 const result=await readStory({text:redact(text),today:today(),provider:own,signal:stop.signal,onEvent:e=>e.type==='model'?log('AI call by '+e.agent,e.model+' at '+e.host):log('Tool used by '+e.agent,e.tool)}).catch(()=>({cases:[],error:'PROVIDER'}));
 if(stop.signal.aborted)return;
 reading=null;
 if(result.cases.length){
  log('Cases suggested by your model',result.cases.length+' to check');
  return review(result.cases,'Suggested by your model. Check every field against your own records.');
 }
 const why=result.error==='TIMEOUT'?'Your model took too long.':result.error?modelError(result.httpStatus??0,result.error==='LIMIT',true):'Your model found none of these delays.';
 log('Your model suggested no case',result.error?'It could not read the story':'Nothing matched');
 const cases=parseIntake(text,today());
 if(cases.length)return review(cases,why+' These come from the reader on this device instead.');
 describe(text);
 $('#error').textContent=why+' '+NO_CASE;
}
function preferences(){
 open('Agent settings',`<p>Bank checks use Cognizant’s browser runtime. ${funded?'The default model runs through our free Worker, subject to a daily limit.':'The default runs a scripted tool sequence in this browser, with no AI model.'} Both modes request records from the selected demo sites. You can run the same checks on your own model instead.</p>
 <form id="settingsForm">
 <p><strong>${provider?'Your own model is on for this tab.':'Use your own model (optional).'}</strong> Use a trusted, browser-compatible provider with tool support. The provider receives agent instructions and status messages, and your words if you use Describe a delay. Your key stays in memory until you reload or reset.</p>
 <label>HTTPS base URL<input name="endpoint" type="url" required value="${safe(provider?.baseUrl||'https://api.openai.com/v1')}" placeholder="https://provider.example/v1"></label>
 <label>Model<input name="model" required value="${safe(provider?.model||'gpt-5.4-mini')}"></label>
 <label>API key<input name="key" ${KEY_FIELD} required autocomplete="off" spellcheck="false" autocapitalize="off" data-agent-check="key" placeholder="${provider?'Re-enter key to save':'Session only'}"></label>
 ${end('Save key and use my model',btn('Reset to default','reset'),'data-agent-check="key-save"')}</form>`);
}


document.addEventListener('click',async e=>{
 const trigger=e.target.closest('[data-go]');
 if(!trigger||trigger.disabled)return;
 // The second click of a double-click lands on whatever the first one has just drawn.
 if(e.detail>1)return;
 const action=trigger.dataset.go;
 if(busy&&!['close','allow','decline','stop'].includes(action)){toast('Finish the current bank check first.');return}
 if(trigger.dataset.i!=null)selected=Number(trigger.dataset.i);
 switch(action){
 case 'check':await bankCheck();break;
 case 'stop':stopCheck();break;
 case 'responsibility':
  open('Review responsibility',`<p>The bank record does not identify the cause. Only choose the bank if there is evidence it caused the delay.</p>
  <form id="faultForm">${select('fault','Who caused the delay?',{unknown:'Not confirmed',bank:'Bank',other:'Outside bank control'},verified[selected].fault)}
  ${end('Update estimate',btn('Back','detail'))}</form>`);break;
 case 'allow':case 'decline':answerConsent?.(action==='allow');answerConsent=null;close();break;
 case 'close':close();break;
 case 'flip':flipped=!flipped;turnBill(flipped);break;
 case 'billcopy':
   try{await navigator.clipboard.writeText($('.bill-letter').textContent);trigger.textContent='Copied'}catch{toast('Select the letter and copy it with your device.')}
   break;
 case 'reset':provider=null;log('Default routing enabled','Own model removed from this tab');close();render();toast('Default routing enabled.');break;
 case 'personal':case 'demo':mode=action;flipped=false;render();break;
 case 'activity':case 'overview':close();location.hash=action;break;
 case 'clear':activity=[];render();break;
 case 'detail':showDetail();break;
 case 'draft':showDraft();break;
 case 'copy':
   try{await navigator.clipboard.writeText($('#draft').value);trigger.textContent='Copied'}catch{$('#draft').select();$('#error').textContent='Copy the selected text using your device.'}
   break;
 case 'scenario':scenarioView();break;
 case 'add':queue=[];queueNote='';personalForm();break;
 case 'edit':queue=[];queueNote='';personalForm(personal[selected],selected);break;
 case 'remove':
  open('Delete this case?',`<p>This removes the entry from the current tab.</p>${steps(btn('Keep case','detail'),btn('Delete case','delete','btn red'))}`);break;
 case 'delete':personal.splice(selected,1);close();log('Case removed','Local entry');render();break;
 case 'describe':describe();break;
 case 'try':$('#intakeForm textarea').value='My UPI payment to a shop failed 9 days ago. I paid off my home loan 40 days ago and I’m waiting for the papers.';break;
 case 'escalate':escalationView();break;
 case 'settings':await routerReady;preferences();break;
 case 'tour':if(dialog.open)close();guide.start('demo',trigger);break;
 case 'help':
 open('How Owed works',`<ol><li><strong>Explore the examples.</strong> Sample dates update daily in India. Choose a scenario to see how different bank records affect the estimate.</li>
 <li><strong>Check with permission.</strong> Each bank has its own helper. Allow or decline each lookup independently. View Activity for the steps taken.</li>
 <li><strong>Review the calculation.</strong> Open a breakdown to see the deadline, rule and next step. Compensation is separate from a refund.</li>
 <li><strong>Try your own dates.</strong> My cases works locally without a bank connection. Estimates are for guidance, with no guarantees or automatic filing.</li></ol>
 ${steps(btn('Privacy & data','privacy'),btn('Start guided tour','tour','btn primary',busy?'disabled':''))}`);break;
 case 'estimate':
  open('About this estimate',`<p>Owed counts calendar days beyond each RBI deadline. The calculation ends on the resolution date or at the end of the displayed date. It deducts compensation already received.</p><p>Cases with missing evidence are excluded. No principal or purchase refunds are included.</p>${sample()?`<p>${report?'Only available fictional records contribute. LOAN-3001 assumes bank responsibility.':'Choose “Check what they owe me” to request the selected records.'}</p>`:''}<a class="link" href="#rules">Read the RBI rules</a>`);break;
 case 'privacy':
  open('Privacy & data',`<p><strong>My cases.</strong> Your dates, drafts and local case descriptions stay in this browser tab and clear on reload. Enter no account numbers, PINs, passwords or real identifiers.</p>
 <p><strong>Demo cases.</strong> Owed asks for permission before loading each bank’s network. Each approved bank receives only its own fictional references. Like any website request, this can reveal connection information such as your IP address to the host.</p>
 <p><strong>Model choice.</strong> Local routing needs no key. A configured model receives instructions and short status messages, and, if you use Describe a delay, the words you type, with long numbers and email or UPI addresses hidden. The bank references and records travel separately. Your key goes directly to your chosen provider.</p>
 <p>Owed is an independent educational tool, not part of the RBI or any bank. It works from the dates you enter and the sample records you allow, and it drafts letters for you to send.</p>${steps(btn('Agent settings','settings'),btn('Close','close','btn primary'))}`);break;
 }
});

dialog.addEventListener('submit',e=>{
 e.preventDefault();
 const form=e.target, d=Object.fromEntries(new FormData(form));
 $('#error').textContent='';
 try{
 switch(form.id){
 case 'scenarioForm':
  const nextRefs=Object.fromEntries(Object.entries(d).filter(([k,v])=>k.endsWith('_ref')&&v));
  if(!Object.keys(nextRefs).length)throw new Error('Choose at least one fictional reference.');
  refs=nextRefs;scenario=d.scenario;
  close();bankCheck(d.draft==='on');break;
 case 'faultForm':
  if(report.draftText)delete report.draftText[verified[selected].id];
  verified[selected].fault=d.fault;
  log('Cause reviewed','Visitor assessment for fictional documents');
  render();showDetail();break;
 case 'caseForm':{
  const r={id:edit>=0?personal[edit].id:'Local-'+crypto.randomUUID().slice(0,8),type:d.type,date:d.date,resolved:d.resolved||null,paid:Number(d.paid||0),resolutionKnown:d.resolution!=='unknown',compensationKnown:d.payment!=='unknown',eligible:d.eligible==='yes'?true:d.eligible==='no'?false:null};
  if(r.type==='papers'){r.fault=d.fault;r.lost=d.lost==='yes'}
  if(r.type==='transfer'||r.type==='imps')r.payee=d.payee;
  if(d.domestic)r.domestic=d.domestic==='yes'?true:d.domestic==='no'?false:null;
  if(r.type==='card'){r.duesCleared=d.cleared||null;r.outstandingDues=Number(d.balance||0)}
  calculate(r,today());
  if(edit>=0)personal[edit]=r;else personal.push(r);
  log(edit>=0?'Case updated':'Case added','Entered on this device');
  queue.shift();render();
  if(queue.length)personalForm(queue[0]);else{close();toast('Estimate updated.')}break;
 }
 case 'intakeForm':{
  if(provider){readWithModel(d.text);break}
  const cases=parseIntake(d.text,today());
  if(!cases.length)throw new Error(NO_CASE);
  review(cases,'');break;
 }
 case 'ombForm':{
  const result=escalation({received:d.received,waitDays:Number(d.wait),reply:d.result==='none'?null:d.reply,dissatisfied:d.result==='none'?null:d.result==='unsatisfied'},today());
  $('#timing').innerHTML=notice(safe(result.reason).replace(/\d{4}-\d\d-\d\d/g,date)+(result.first&&result.status!=='expired'?'<br>File from <strong>'+date(result.first)+'</strong>':'')+(result.deadline&&result.status!=='resolved'?'<br>Ordinary filing deadline <strong>'+date(result.deadline)+'</strong>':'')+(result.status==='ready'?'<br>'+external('https://cms.rbi.org.in/','Open RBI complaint portal'):''));
  break;
 }
 case 'settingsForm':{
  let u;
  try{u=new URL(d.endpoint)}catch{}
  if(!u||u.protocol!=='https:'||u.username||u.password||u.search||u.hash||[...Object.values(banks),fundingOrigin,location.origin].includes(u.origin)||!d.model.trim()||!d.key.trim()||d.key.trim()==='demo')throw new Error('Enter a separate HTTPS endpoint, model and valid key.');
  provider={apiKey:d.key.trim(),baseUrl:u.href,model:d.model.trim()};
  log('Own model enabled','For this tab only');
  close();render();toast('Custom model enabled for this tab.');break;
 }
 }
 }catch(err){$('#error').textContent=err.message}
});
render();

