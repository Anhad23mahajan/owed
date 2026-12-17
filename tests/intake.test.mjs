import test from 'node:test';
import assert from 'node:assert/strict';
import { classify, parseIntake, redact } from '../owed/intake.js';

const inspect = (s, asOf = '2026-12-19') => parseIntake(s, asOf).map(item => {
  assert.ok(item.confidence > 0 && item.confidence <= 1);
  assert.deepEqual(Object.keys(item).sort(), ['confidence','date','type']);
  return [item.type, item.date];
});

test('both cases in the project brief, including a continuation sentence', () => {
  const expected = [['merchant', '2026-12-10'], ['papers', '2026-11-09']];
  assert.deepEqual(inspect('I paid a shop 9 days ago. Payment failed and the money never came back. My loan was closed 40 days ago but I’m still waiting on the deeds.'), expected);
  assert.deepEqual(inspect('A UPI payment to a shop failed 9 days ago. I paid off my home loan 40 days ago and my papers have not come back.'), expected);
  assert.deepEqual(inspect('My UPI payment at the supermarket failed 9 days ago and I closed my mortgage 40 days ago.'), expected);
});

test('one problem told in two sentences is one case, two dated problems stay two', () => {
  assert.deepEqual(inspect('I repaid my home loan on 1 October 2026 and the property papers are not returned.'), [['papers','2026-10-01']]);
  assert.deepEqual(inspect('I closed my credit card on 1 December 2026. The card is still not closed by the bank.'), [['card','2026-12-01']]);
  assert.deepEqual(inspect('I repaid my home loan on 1 October 2026. I repaid another loan on 1 November 2026 and the papers are not back.'), [['papers','2026-10-01'], ['papers','2026-11-01']]);
});

test('payment rail alone does not establish the recipient', () => {
  assert.equal(classify('My UPI payment failed and the merchant never got it'), 'merchant');
  assert.equal(classify('I sent money to my colleague using UPI'), 'transfer');
  assert.equal(classify('UPI transaction pending'), 'upi');
  assert.equal(classify('I paid someone through a QR code on UPI and the money was debited'), 'upi');
  assert.equal(classify('Bank has not returned my original title deeds'), 'papers');
});

test('relative dates are computed at calendar boundaries in UTC', () => {
  assert.deepEqual(inspect('I paid a merchant yesterday.', '2024-03-01'), [['merchant','2024-02-29']]);
  assert.deepEqual(inspect('UPI transfer to a friend 3 days ago.', '2026-01-02'), [['transfer','2025-12-30']]);
});

test('absolute dates, both day and month first forms and unambiguous DD/MM/YYYY', () => {
  for (const s of ['2026-12-17', '17 Dec 2026', 'December 17th, 2026', '17/12/2026']) {
    assert.deepEqual(inspect('I repaid my home loan on ' + s), [['papers','2026-12-17']]);
  }
});

test('unknown, invalid, approximate, future and conflicting dates remain blank', () => {
  for (const s of ['on 2026-02-29', 'on 05/12/2026', 'about 8 days ago', '10 days ago or 9 days ago', 'on Monday', 'last night', 'on 19 December', 'in 2028', 'on 2026-12-20']) {
    assert.deepEqual(inspect('UPI payment failed ' + s), [['upi', null]], s);
  }
  assert.deepEqual(inspect('UPI payment failed 9 days ago', 'not an ISO date'), [['upi', null]]);
});

test('a reversal date alone is not a start date', () => {
  assert.deepEqual(inspect('My UPI payment was reversed yesterday'), [['upi', null]]);
});

test('do not guess at unrelated topics, card refunds or overlength inputs', () => {
  for (const s of ['',undefined,'Hello there','I want a loan', 'I used a debit card to pay the shop', 'UPI payment PIN blocked', 'My NEFT transfer was delayed', 'How do I withdraw cash from an ATM', 'What is IMPS','Check my credit score','I need a refund for my cancelled purchase', 'UPI failure'.repeat(500)]) {
    assert.deepEqual(inspect(s), [], String(s).slice(0,65));
  }
  assert.equal(classify('Weather report'), 'unsupported');
});

test('Explicit card closure and credit report correction can be reviewed locally',()=>{
  assert.deepEqual(inspect('I requested credit card closure 30 days ago. I filed a credit report complaint 45 days ago.'),[ ['card','2026-11-19'], ['report','2026-11-04'] ]);
  assert.equal(classify('My card payment failed'), 'unsupported');
});

test('numbers and addresses that identify someone are hidden before a model sees them', () => {
  assert.equal(redact('Card 4111 1111 1111 1111, account 123456789012, phone 98765 43210, PAN ABCDE1234F, mail me at a.b@example.com or asha@okaxis.'),
    'Card [number], account [number], phone [number], PAN [number], mail me at [address] or [address]');
  const dates = 'I paid on 2026-12-01 and it failed; I repaid my loan on 9 October 2026, 40 days ago, ₹2,30,000.';
  assert.equal(redact(dates), dates);
});

test('ATM cash and IMPS failures are read on this device', () => {
  assert.deepEqual(inspect('ATM did not dispense cash'), [['atm', null]]);
  assert.deepEqual(inspect('The ATM debited my account 9 days ago but no cash came out.'), [['atm', '2026-12-10']]);
  assert.deepEqual(inspect('I sent money by IMPS 3 days ago and it was not credited. The ATM did not give cash yesterday.'), [['imps', '2026-12-16'], ['atm', '2026-12-18']]);
});

test('grouped phone, account and card numbers are hidden too, and failures told two ways are read', () => {
  assert.equal(redact('Call 987 654 3210 or (022) 2345 6789; card 3782 822463 10005.'), 'Call [number] or [number]; card [number].');
  assert.deepEqual(inspect('I withdrew cash from an ATM 3 days ago. It was not dispensed but my account was debited.'), [['atm', '2026-12-16']]);
  assert.deepEqual(inspect("The ATM wasn't giving cash yesterday"), [['atm', '2026-12-18']]);
});
