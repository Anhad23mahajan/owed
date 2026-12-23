import { test } from "node:test";
import assert from "node:assert/strict";
import { calculate, escalation, remainingCompensation } from "../owed/rules.js";

const asOf = "2026-12-19";
const merchant = {
  id: "M-1", type: "merchant", date: "2026-12-10", resolved: null,
  paid: 0, eligible: true, domestic: true, fault: "unknown", lost: false
};
const papers = { ...merchant, id: "L-1", type: "papers", date: "2026-11-09", fault: "bank" };
const transfer = { ...merchant, id: "T-1", type: "transfer", payee: "beneficiary" };
const run = (record, changes = {}) => calculate({ ...record, ...changes }, asOf);

test("Dec 19 demo includes only verified compensation balances", () => {
  const payment = run(merchant);
  const loan = run(papers);
  const pending = run(papers, { fault: "unknown" });
  assert.equal(payment.dueDate, "2026-12-15");
  assert.equal(loan.dueDate, "2026-12-09");
  assert.equal(payment.rate, 100);
  assert.equal(loan.rate, 5000);
  assert.equal(payment.outstanding, 400);
  assert.equal(loan.outstanding, 50000);
  assert.equal(payment.outstanding + loan.outstanding, 50400);
  assert.equal(pending.status, "uncertain");
  assert.equal(pending.gross, 50000);
  assert.equal(pending.outstanding, null);
  for (const result of [payment, loan, pending]) {
    assert.match(result.source, /^https:\/\/www\.rbi\.org\.in\//);
    assert.ok(result.reason && result.next);
  }
});

for (const [record, startOnTime, startLate, amount] of [
  [transfer, "2026-12-18", "2026-12-17", 100],
  [merchant, "2026-12-14", "2026-12-13", 100],
  [papers, "2026-11-19", "2026-11-18", 5000],
  [{ ...papers, lost: true }, "2026-10-20", "2026-10-19", 5000]
]) {
  test(`${record.type} deadline for ${startOnTime} and first day beyond it`, () => {
    const exact = run(record, { date: startOnTime });
    assert.equal(exact.dueDate, asOf);
    assert.equal(exact.daysLate, 0);
    assert.equal(exact.outstanding, 0);
    assert.equal(exact.status, "on-time");
    const late = run(record, { date: startLate });
    assert.equal(late.daysLate, 1);
    assert.equal(late.outstanding, amount);
    assert.equal(late.status, "eligible");
  });
}

test("stop at resolution, deduct compensation, never produce a negative balance", () => {
  const partial = run(merchant, { paid: 100 });
  assert.equal(partial.gross, 400);
  assert.equal(partial.outstanding, 300);
  assert.equal(run(merchant, { resolved: "2026-12-17" }).outstanding, 200);
  assert.equal(run(merchant, { resolved: "2026-12-10" }).status, "on-time");
  assert.equal(run(papers, { resolved: "2026-12-11", paid: 3000 }).outstanding, 7000);
  for (const paid of [400, 500]) {
    const result = run(merchant, { paid });
    assert.equal(result.outstanding, 0);
    assert.equal(result.status, "paid");
  }
});

test("unknown eligibility is conditional, an excluded case contributes zero", () => {
  for (const record of [merchant, papers, transfer]) {
    const pending = run(record, { eligible: null });
    assert.equal(pending.status, "uncertain");
    assert.equal(pending.outstanding, null);
    const excluded = run(record, { eligible: false });
    assert.equal(excluded.status, "ineligible");
    assert.equal(excluded.outstanding, 0);
    assert.equal(excluded.gross, 0);
  }
  assert.equal(run(papers, { fault: "other" }).status, "ineligible");
});

test("the transfer recipient is explicit, never inferred from the debit", () => {
  const { payee, ...unconfirmed } = transfer;
  assert.equal(run(unconfirmed).status, "uncertain");
  assert.equal(run(transfer, { payee: "unknown" }).outstanding, null);
  assert.match(run(transfer).reason, /beneficiary/);
  assert.match(run(transfer, { payee: "sender" }).reason, /sender/);
});

test("the original document deadline controls the December 2023 start", () => {
  assert.equal(run(papers, { date: "2023-10-31" }).status, "ineligible");
  assert.equal(run(papers, { date: "2023-10-31", lost: true }).status, "ineligible");
  const included = run(papers, { date: "2023-11-01", resolved: "2023-12-02" });
  assert.equal(included.dueDate, "2023-12-01");
  assert.equal(included.outstanding, 5000);
});

test("calendar math spans leap days, new years and changes of local UTC offset", () => {
  assert.equal(run(merchant, { date: "2024-02-24", resolved: "2024-03-01" }).daysLate, 1);
  assert.equal(run(merchant, { date: "2025-12-30", resolved: "2026-01-06" }).daysLate, 2);
  assert.equal(run(transfer, { date: "2026-03-07", resolved: "2026-03-09" }).daysLate, 1);
});

test("refuse malformed bank records without estimating an amount", () => {
  for (const value of [null, undefined, [], 123, {}, "M-1"]) {
    assert.throws(() => calculate(value, asOf), TypeError);
  }
  for (const changes of [
    { id: " " }, { type: "card" }, { type: "constructor" }, { date: null },
    { date: "2026-02-29" }, { date: "2026-12-1" }, { date: "0000-01-01" },
    { resolved: undefined }, { resolved: "2026-12-12T00:00:00Z" }, { date: "2026-10-32" },
    { paid: -1 }, { paid: 0.5 }, { paid: NaN }, { paid: Number.MAX_SAFE_INTEGER + 1 },
    { paid: "100" }, { paid: undefined }, { fault: "maybe" }, { lost: "false" },
    { eligible: 1 }, { eligible: undefined }, { payee: "merchant" }
  ]) assert.throws(() => run(merchant, changes), TypeError);
  assert.throws(() => run(papers, { fault: undefined }), TypeError);
  assert.throws(() => run(papers, { lost: undefined }), TypeError);
  assert.throws(() => calculate(merchant, "2026-12-40"), TypeError);
  assert.throws(() => run(merchant, { date: "2026-12-20" }), RangeError);
  assert.throws(() => run(merchant, { resolved: "2026-12-20" }), RangeError);
  assert.throws(() => run(merchant, { resolved: "2026-12-09" }), RangeError);
  assert.throws(() => calculate({ ...merchant, date: "9999-12-31" }, "9999-12-31"), RangeError);
});

const complaint = { received: "2026-07-01", reply: null };
test("a draft or a pre-scheme calculation cannot open filing", () => {
  assert.equal(escalation({ received: null }, asOf).status, "complain-first");
  assert.equal(escalation({ received: "2026-05-01" }, "2026-06-30").status, "uncertain");
});

test("no reply allows the full response period and an inclusive 90-day filing period", () => {
  for (const waitDays of [undefined, 10, 30]) {
    const record = { ...complaint, waitDays };
    assert.equal(escalation(record, "2026-07-31").status, "waiting");
    assert.equal(escalation(record, "2026-08-01").status, "ready");
    assert.equal(escalation(record, "2026-10-29").status, "ready");
    assert.equal(escalation(record, "2026-10-29").deadline, "2026-10-29");
    assert.equal(escalation(record, "2026-10-30").status, "expired");
  }
});

test("longer applicable response period moves both dates", () => {
  const slow = { ...complaint, waitDays: 45 };
  assert.equal(escalation(slow, "2026-08-15").status, "waiting");
  assert.equal(escalation(slow, "2026-08-16").status, "ready");
  assert.equal(escalation(slow, "2026-08-16").deadline, "2026-11-13");
});

test("reply can open escalation early or move the deadline later", () => {
  const early = { ...complaint, reply: "2026-07-03", dissatisfied: true };
  assert.equal(escalation(early, early.reply).status, "ready");
  assert.equal(escalation(early, early.reply).deadline, "2026-10-29");
  const late = { ...early, reply: "2026-08-10" };
  assert.equal(escalation(late, late.reply).deadline, "2026-11-08");
  assert.equal(escalation({ ...late, dissatisfied: false }, late.reply).status, "resolved");
  assert.equal(escalation({ ...late, dissatisfied: null }, late.reply).status, "uncertain");
});

test("refuse malformed complaint data", () => {
  for (const changes of [
    { waitDays: -1 }, { waitDays: 30.5 }, { waitDays: "30" },
    { reply: "2026-06-30" }, { reply: "2026-12-20" }, { received: "2026-12-20" },
    { received: "2026-07-00" }, { received: null, reply: "2026-07-15" },
    { dissatisfied: "false" }, { dissatisfied: true }, { waitDays: Number.MAX_SAFE_INTEGER }
  ]) assert.throws(() => escalation({ ...complaint, ...changes }, asOf));
});

const card = {
  id: "C-1", type: "card", date: "2026-12-01", resolved: null,
  paid: 0, eligible: true, duesCleared: null, outstandingDues: 0
};
const report = {
  id: "R-1", type: "report", date: "2026-10-01", resolved: "2026-11-03",
  paid: 0, eligible: true
};

test("build plan §8 matches the published test table, including both filing windows", async () => {
  await import("./date-cases.mjs");
});

test("both UPI rules require domestic transactions on or after 15 October 2019", () => {
  for (const record of [merchant, transfer]) {
    const old = run(record, { date: "2019-10-14", resolved: "2019-10-22" });
    assert.equal(old.status, "ineligible");
    assert.equal(old.gross, 0);
    const covered = run(record, { date: "2019-10-15", resolved: "2019-10-22", domestic: true });
    assert.equal(covered.status, "eligible");
    assert.equal(run(record, { domestic: false }).outstanding, 0);
    assert.equal(run(record, { domestic: null }).outstanding, null);
    assert.throws(() => run(record, { domestic: "yes" }), TypeError);
  }
  const lateCredit = run(transfer, { resolved: "2026-12-13" });
  assert.equal(lateCredit.outstanding, 200);
  assert.match(lateCredit.reason, /beneficiary/);
});

test("unknown resolution or compensation never silently becomes a claim", () => {
  for (const record of [merchant, transfer, papers, card, report]) {
    for (const changes of [
      { resolutionKnown: false }, { compensationKnown: false },
      { resolutionKnown: false, compensationKnown: false }
    ]) {
      const pending = run(record, changes);
      assert.equal(pending.status, "uncertain");
      assert.equal(pending.outstanding, null);
      if (changes.resolutionKnown === false) assert.match(pending.next, /resolved/);
      if (changes.compensationKnown === false) assert.match(pending.next, /compensation/);
    }
    assert.throws(() => run(record, { resolutionKnown: "yes" }), TypeError);
    assert.throws(() => run(record, { compensationKnown: null }), TypeError);
  }
  const reversed = calculate({ ...merchant, date: "2026-12-04", resolved: "2026-12-12" }, "2026-12-13");
  assert.equal(reversed.outstanding, 300);
});

test("the bank owes assistance with lost originals even before any penalty starts", () => {
  const replacement = run(papers, { lost: true });
  assert.equal(replacement.status, "on-time");
  assert.match(replacement.next, /replacement copies and cover the costs/);
  const pending = run(papers, { lost: true, date: "2026-10-15", fault: "unknown" });
  assert.equal(pending.outstanding, null);
  assert.match(pending.next, /replacement copies/);
  assert.match(pending.next, /reason/);
});

test("card estimate excludes Sundays, second and fourth Saturdays and national holidays", () => {
  // First, second, third, fourth and fifth Saturdays respectively.
  for (const [date, expected] of [
    ["2026-12-01", "2026-12-09"], ["2026-12-07", "2026-12-16"],
    ["2026-12-14", "2026-12-22"], ["2026-12-21", "2026-12-30"],
    ["2026-08-24", "2026-09-01"],
    // 24–26 January combines a fourth Saturday, a Sunday and Republic Day.
    ["2026-01-16", "2026-01-27"],
    ["2026-10-01", "2026-10-12"], ["2026-08-10", "2026-08-19"]
  ]) {
    const result = calculate({ ...card, date }, "2027-01-01");
    assert.equal(result.dueDate, expected, date);
    assert.match(result.reason, /holidays/);
    assert.match(result.source, /id=13155$/);
  }
  // The Sunday and second Saturday after the deadline both count as late days.
  const closed = run(card, { resolved: "2026-12-13" });
  assert.equal(closed.gross, 2000);
  assert.equal(closed.daysLate, 4);
  assert.equal(run(card, { resolved: "2026-12-09" }).status, "on-time");
  assert.equal(run(card, { resolved: "2026-12-10", paid: 100 }).outstanding, 400);
  assert.equal(run(card, { resolved: "2026-12-10", paid: 500 }).status, "paid");
});

test("card working days run after both the closure request and payment", () => {
  assert.equal(run(card).dueDate, "2026-12-09");
  assert.equal(run(card, { duesCleared: "2026-11-23" }).dueDate, "2026-12-09");
  assert.equal(run(card, { duesCleared: "2026-12-07" }).dueDate, "2026-12-16");
  const unpaid = run(card, { outstandingDues: 250 });
  assert.equal(unpaid.status, "ineligible");
  assert.equal(unpaid.dueDate, null);
  assert.equal(unpaid.outstanding, 0);
  assert.equal(unpaid.daysLate, 0);
  for (const changes of [
    { duesCleared: undefined }, { duesCleared: "2026-02-30" },
    { outstandingDues: -1 }, { outstandingDues: undefined }, { outstandingDues: 0.5 }
  ]) assert.throws(() => run(card, changes), TypeError);
  assert.throws(() => run(card, { duesCleared: "2026-12-20" }), RangeError);
  assert.throws(() => run(card, { duesCleared: "2026-12-08", resolved: "2026-12-07" }), RangeError);
});

test("one correction complaint uses the date the corrected report was sent", () => {
  const result = run(report);
  assert.equal(result.dueDate, "2026-10-31");
  assert.equal(result.daysLate, 3);
  assert.equal(result.gross, 300);
  assert.equal(result.outstanding, 300);
  assert.match(result.source, /id=13154$/);
  assert.match(result.next, /five working days/);
  assert.equal(run(report, { paid: 200 }).outstanding, 100);
  assert.equal(run(report, { paid: 300 }).status, "paid");
  assert.equal(run(report, { eligible: null }).status, "uncertain");
  assert.match(run(report, { eligible: null }).next, /35\(12\)/);
  assert.equal(run(report, { eligible: false }).outstanding, 0);
});

test("earlier filings and closure requests stay outside the supported periods", () => {
  assert.equal(run(card, { date: "2022-06-30" }).status, "ineligible");
  assert.equal(run(card, { date: "2022-07-01" }).status, "eligible");
  assert.equal(run(report, { date: "2024-04-25" }).status, "ineligible");
  assert.equal(run(report, { date: "2024-04-26" }).status, "eligible");
});

test('Filing dates are explicit for a pending complaint and an unsatisfactory reply',()=>{
 const received='2026-12-01';
 assert.equal(escalation({received},'2026-12-20').first,'2027-01-01');
 assert.equal(escalation({received,reply:'2026-12-10',dissatisfied:true},'2026-12-20').first,'2026-12-10');
 // A reply that arrives after the 30-day wait does not move the earliest filing date later.
 assert.equal(escalation({received:'2026-09-01',reply:'2026-10-20',dissatisfied:true},'2026-12-20').first,'2026-10-02');
});

test("ATM and IMPS follow rows 1(a) and 3(a) of the 2019 circular", () => {
  const atm = { ...merchant, id: "A-1", type: "atm" };
  const imps = { ...transfer, id: "I-1", type: "imps", date: "2026-12-17" };
  assert.deepEqual([run(atm).dueDate, run(atm).daysLate, run(atm).outstanding], ["2026-12-15", 4, 400]);
  assert.equal(run(atm, { date: "2026-12-14" }).status, "on-time");
  assert.equal(run(atm, { domestic: false }).status, "ineligible");
  assert.equal(run(atm, { date: "2019-10-14" }).status, "ineligible");
  assert.equal(run(atm, { eligible: null }).status, "uncertain");
  assert.deepEqual([run(imps).dueDate, run(imps).daysLate, run(imps).outstanding], ["2026-12-18", 1, 100]);
  assert.equal(run(imps, { payee: "unknown" }).status, "uncertain");
  assert.equal(run(imps, { payee: "sender" }).outstanding, 100);
});

test("payment eligibility requires an explicit domestic transaction", () => {
  for (const type of ["merchant", "transfer", "atm", "imps"]) {
    const record = { ...merchant, type, payee: "beneficiary" };
    delete record.domestic;
    const missing = run(record);
    assert.equal(missing.status, "uncertain", type);
    assert.equal(missing.outstanding, null, type);
    assert.equal(run(record, { domestic: null }).outstanding, null, type);
    assert.equal(run(record, { domestic: false }).status, "ineligible", type);
    assert.equal(run(record, { domestic: true }).status, "eligible", type);
    if (type === "atm") assert.match(missing.next, /ATM/);
  }
});

test("each step of a partly compensated receipt shows only the net balance", () => {
  const record = { ...merchant, paid: 100 };
  const result = calculate(record, asOf);
  const frames = [1, 2, 3, 4].map(days => remainingCompensation(days, result.rate, record.paid));
  assert.deepEqual(frames, [0, 100, 200, 300]);
  assert.equal(frames.at(-1), result.outstanding);
  assert.equal(remainingCompensation(1, result.rate, 500), 0);
  assert.equal(remainingCompensation(1, result.rate), 100);
});
