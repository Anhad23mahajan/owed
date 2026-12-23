import test from 'node:test';
import assert from 'node:assert/strict';
import {lineFor, skippedLine, lettersFor, stageHTML} from '../owed/bill.js';
import {calculate, remainingCompensation} from '../owed/rules.js';

const day='2026-12-17';
const side={bank:'one',bankName:'Demo Bank One'};
const base={eligible:true,domestic:true,paid:0,resolved:null};
const line=(r,s=side)=>({...lineFor({record:r,...calculate(r,day)},day,s),shown:true});
const payment=line({...base,id:'PAY-1001',type:'merchant',date:'2026-12-08'});
const immediate=line({...base,id:'PAY-1002',type:'merchant',date:day});
const report=line({...base,id:'CR-4001',type:'report',date:'2026-11-02'},{bank:'two',bankName:'Demo Bank Two'});
const pending=line({...base,id:'LOAN-3003',type:'papers',date:'2026-11-07',fault:'unknown',lost:false});
const gap={...skippedLine('CARD-9999','Card','not-found',side),shown:true};
const ticket=lines=>stageHTML({day,lines,total:lines.reduce((total,l)=>total+(l.amount||0),0),sides:null,letter:''});
test('empty, unapproved, missing and uncertain bills withhold a total',()=>{
 for (const rows of [[],[gap],[pending],[gap,pending],[{...payment,shown:false}]]) {
  assert.match(ticket(rows),/class="bill-total"[^>]*>—</);
  assert.doesNotMatch(ticket(rows),/₹0/);
 }
});
test('a known zero and a mixed partial result retain their meaning',()=>{
 assert.match(ticket([immediate]),/class="bill-total"[^>]*>₹0</);
 assert.match(ticket([payment,gap]),/class="bill-total"[^>]*>₹400</);
 assert.match(ticket([payment,gap]),/Only verified amounts/);
});
test('each demo letter carries its own warning and any allocation limits',()=>{
 const drafts=lettersFor([payment,report,gap],day).split('----------');
 assert.equal(drafts.length,2);
 for(const draft of drafts) assert.match(draft.trim(),/^FICTIONAL EXAMPLE. DO NOT SEND/);
 assert.match(drafts[1],/only your share/);
 assert.equal(lettersFor([gap,pending,immediate],day),'');
});
test('each intermediate day deducts the recorded amount without going negative',()=>{
 assert.deepEqual([1,2,3,4].map(d=>remainingCompensation(d,100,150)),[0,50,150,250]);
});

test('the receipt offers one sample letter per bank with a balance',()=>{
 const html=lines=>stageHTML({day,lines,sides:[],total:lines.reduce((n,l)=>n+l.amount,0),letter:lettersFor(lines,day)});
 const oneBank=html([payment,immediate]);
 assert.match(oneBank,/>View sample letter</);
 assert.match(oneBank,/>Copy letter</);
 const twoBanks=html([payment,report]);
 assert.match(twoBanks,/>View sample letters</);
 assert.match(twoBanks,/>Copy letters</);
 assert.doesNotMatch(html([immediate]),/data-go="flip"/);
});
test('personal draft actions and demo letters have distinct labels',()=>{
 const html=stageHTML({day,sides:null,lines:[payment],total:400,letter:'Local draft'});
 assert.match(html,/>View draft letter</);
 assert.doesNotMatch(html,/View sample/);
});
test('each final receipt line opens its own case even after sorting by bank',()=>{
 const html=ticket([{...report,caseIndex:1},{...payment,caseIndex:0},gap]);
 assert.match(html,/data-line="CR-4001"[^]*?data-go="inspect" data-i="1"/);
 assert.match(html,/data-line="PAY-1001"[^]*?data-go="inspect" data-i="0"/);
 assert.equal((html.match(/data-go="inspect"/g)||[]).length,2);
});
