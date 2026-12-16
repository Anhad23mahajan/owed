import test from 'node:test';
import assert from 'node:assert/strict';
import {fromBank} from '../owed/evidence.js';
import {calculate} from '../owed/rules.js';
import {lookup as one} from '../bank-one/records.js';
import {lookup as two} from '../bank-two/records.js';

const date='2026-12-20', now=new Date(date+'T07:00Z');
const refs={payment_ref:'PAY-1001',loan_ref:'LOAN-3001',card_ref:'CARD-2001',report_ref:'CR-4001'};
const records={payment_record:one('payment',refs.payment_ref,now),loan_record:two('loan',refs.loan_ref,now),
  card_record:one('card',refs.card_ref,now),report_record:two('report',refs.report_ref,now)};
test('Both bank fixtures translate to all four rule inputs',()=>{
 const outputs=fromBank(records,refs).map(r=>calculate(r,date));
 assert.deepEqual(outputs.slice(0,2).map(r=>r.outstanding),[400,50000]);
 assert.equal(outputs[3].outstanding,1500);
 assert.ok(outputs[2].outstanding>0);
});
test('The special sample assumption never carries over to another reference',()=>{
 const [r]=fromBank({loan_record:records.loan_record},{loan_ref:'LOAN-3003'});
 assert.equal(r.fault,'unknown');
 assert.equal(calculate(r,date).outstanding,null);
 assert.throws(()=>fromBank(records,{}));
 assert.deepEqual(fromBank({},refs),[]);
});
test('Partial payment and resolved examples deduct and stop counting respectively',()=>{
 for(const [id,amount] of [['PAY-1002',200],['PAY-1003',300],['PAY-1004',100]]) {
   const [r]=fromBank({payment_record:one('payment',id,now)},{payment_ref:id});
   assert.equal(calculate(r,date).outstanding,amount);
 }
});
