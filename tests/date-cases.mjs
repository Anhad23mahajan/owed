// Hand-calculated expectations are checked before writing or comparing the CSV.
// From the project root, run node tests/date-cases.mjs [--write].
import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { calculate, escalation } from "../owed/rules.js";

const asOf = "2026-12-20";
const rows = [[
  "Test", "Case", "Start date", "Through date", "Resolved or reply date", "Qualifying event",
  "Domestic", "Recipient", "Bank responsibility", "Lost or damaged", "Card dues cleared",
  "Card dues INR", "Compensation paid INR", "Due date", "Days late", "Expected status",
  "Expected outstanding INR", "Earliest filing", "Last filing", "Next step"
]];

function check(name, type, date, due, late, status, outstanding, options = {}) {
  const payment = ["merchant", "transfer", "atm", "imps"].includes(type);
  const record = {
    id: `TEST-${rows.length}`, type, date, resolved: null, paid: 0, eligible: true,
    ...(payment && { domestic: true }),
    ...(type === "papers" && { fault: "bank", lost: false }),
    ...options
  };
  const result = calculate(record, asOf);
  assert.deepEqual([result.dueDate, result.daysLate, result.status, result.outstanding],
    [due, late, status, outstanding], name);
  rows.push([
    name, type, date, asOf, record.resolved ?? "Pending", record.eligible,
    payment ? record.domestic ?? "Unknown" : "", record.payee, record.fault, record.lost,
    record.duesCleared, record.outstandingDues, record.paid, due, late, status,
    outstanding ?? "Needs evidence", "", "", result.next
  ]);
}

// Build plan §8 plus the original calculator's boundary and evidence cases.
const beneficiary = { payee: "beneficiary" };
check("Transfer on deadline", "transfer", "2026-12-19", "2026-12-20", 0, "on-time", 0, beneficiary);
check("Transfer one day late", "transfer", "2026-12-18", "2026-12-19", 1, "eligible", 100, beneficiary);
check("Unknown recipient", "transfer", "2026-12-18", "2026-12-19", 1, "uncertain", null, { payee: "unknown" });
check("Merchant on deadline", "merchant", "2026-12-15", "2026-12-20", 0, "on-time", 0);
check("Merchant one day late", "merchant", "2026-12-14", "2026-12-19", 1, "eligible", 100);
check("Standard merchant", "merchant", "2026-12-11", "2026-12-16", 4, "eligible", 400);
check("Principal reversed", "merchant", "2026-12-01", "2026-12-06", 3, "eligible", 300, { resolved: "2026-12-09" });
check("Compensation partly paid", "merchant", "2026-12-11", "2026-12-16", 4, "eligible", 300, { paid: 100 });
check("Compensation paid in full", "merchant", "2026-12-11", "2026-12-16", 4, "paid", 0, { paid: 400 });
check("Successful purchase refund", "merchant", "2026-12-11", "2026-12-16", 4, "ineligible", 0, { eligible: false });
check("Cross-border payment", "merchant", "2026-12-11", "2026-12-16", 4, "ineligible", 0, { domestic: false });
check("Unknown locations", "merchant", "2026-12-11", "2026-12-16", 4, "uncertain", null, { domestic: null });
check("ATM on deadline", "atm", "2026-12-15", "2026-12-20", 0, "on-time", 0);
check("ATM twelve days ago", "atm", "2026-12-08", "2026-12-13", 7, "eligible", 700);
check("IMPS recipient", "imps", "2026-12-18", "2026-12-19", 1, "eligible", 100, beneficiary);
check("IMPS location unknown", "imps", "2026-12-18", "2026-12-19", 1, "uncertain", null,
  { ...beneficiary, domestic: null });

check("Papers on deadline", "papers", "2026-11-20", "2026-12-20", 0, "on-time", 0);
check("Papers one day late", "papers", "2026-11-19", "2026-12-19", 1, "eligible", 5000);
check("Standard papers", "papers", "2026-11-10", "2026-12-10", 10, "eligible", 50000);
check("Unknown cause", "papers", "2026-11-10", "2026-12-10", 10, "uncertain", null, { fault: "unknown" });
check("Outside bank control", "papers", "2026-11-10", "2026-12-10", 10, "ineligible", 0, { fault: "other" });
check("Lost standard papers", "papers", "2026-11-10", "2027-01-09", 0, "on-time", 0, { lost: true });
check("Lost on deadline", "papers", "2026-10-21", "2026-12-20", 0, "on-time", 0, { lost: true });
check("Lost one day late", "papers", "2026-10-20", "2026-12-19", 1, "eligible", 5000, { lost: true });

check("Report on deadline", "report", "2026-11-20", "2026-12-20", 0, "on-time", 0);
check("Late report", "report", "2026-11-05", "2026-12-05", 15, "eligible", 1500);
check("Corrected report sent", "report", "2026-10-01", "2026-10-31", 3, "eligible", 300, { resolved: "2026-11-03" });
check("Card closure estimate", "card", "2026-12-01", "2026-12-09", 11, "eligible", 5500,
  { duesCleared: "2026-12-01", outstandingDues: 0 });
check("Card balance unpaid", "card", "2026-12-01", null, 0, "ineligible", 0,
  { duesCleared: null, outstandingDues: 600 });

function filing(name, reply, status, first) {
  const complaint = { received: "2026-12-01", reply, dissatisfied: reply ? true : null };
  const result = escalation(complaint, asOf);
  assert.equal(result.status, status, name);
  assert.equal(result.deadline, "2027-03-31", name);
  assert.equal(escalation(complaint, first).status, "ready", name);
  assert.equal(escalation(complaint, "2027-03-31").status, "ready", name);
  assert.equal(escalation(complaint, "2027-04-01").status, "expired", name);
  rows.push([
    name, "ombudsman", complaint.received, asOf, reply ?? "No reply", "", "", "", "", "",
    "", "", "", "", "", status, "", first, result.deadline, result.reason
  ]);
}
filing("No reply", null, "waiting", "2027-01-01");
filing("Unsatisfactory reply", "2026-12-10", "ready", "2026-12-10");
assert.equal(escalation({ received: "2026-12-01" }, "2026-12-31").status, "waiting");

const csv = rows.map(row => row.map(value => '"' + String(value ?? "").replaceAll('"', '""') + '"').join(",")).join("\n") + "\n";
const file = new URL("../docs/Test-cases.csv", import.meta.url);
if (process.argv.includes("--write")) writeFileSync(file, csv);
assert.equal(readFileSync(file, "utf8").replaceAll("\r\n", "\n"), csv);
console.log(rows.length - 1, "verified cases match docs/Test-cases.csv");
