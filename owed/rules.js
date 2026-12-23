// Inputs are calendar dates in India. UTC is only a stable integer day index.
const DAY = 86_400_000;
const UPI = "https://www.rbi.org.in/scripts/NotificationUser.aspx?Id=11693";
const DIRECTIONS = "https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=";
const RULES = {
  merchant: { days: 5, rate: 100, source: UPI },
  transfer: { days: 1, rate: 100, source: UPI },
  atm: { days: 5, rate: 100, source: UPI }, // Annex row 1(a)
  imps: { days: 1, rate: 100, source: UPI }, // Annex row 3(a)
  papers: { days: 30, rate: 5000, source: DIRECTIONS + "13140" }, // ¶¶354–360
  card: { days: 7, rate: 500, source: DIRECTIONS + "13155" }, // ¶19
  report: { days: 30, rate: 100, source: DIRECTIONS + "13154" } // ¶35
};

function check(condition, message) {
  if (!condition) throw new TypeError(message);
}

function day(value, field) {
  check(typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !value.startsWith("0000"),
    `Expected a YYYY-MM-DD date for ${field}.`);
  const ms = Date.parse(value + "T00:00:00Z");
  check(Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value,
    `Invalid calendar date for ${field}.`);
  return ms / DAY;
}

function iso(index) {
  const date = new Date(index * DAY);
  if (!(date.getUTCFullYear() <= 9999)) throw new RangeError("Deadline outside the supported calendar.");
  return date.toISOString().slice(0, 10);
}

function checkObject(input) {
  check(input && typeof input === "object" && !Array.isArray(input), "Expected a record.");
}

function checkInterval(start, end, today) {
  if (start > end || end > today) throw new RangeError("Dates must be in order and no later than the calculation date.");
}

// The cardholder's time to clear dues is excluded. This assumes immediate
// notice of dues and a normal bank week. The three national holidays, when
// banks across India are closed, are skipped. Other bank holidays can still
// move the deadline later.
const NATIONAL_HOLIDAYS = ["01-26", "08-15", "10-02"];
function cardDeadline(record, start, stop) {
  const { duesCleared, outstandingDues } = record;
  check(Number.isSafeInteger(outstandingDues) && outstandingDues >= 0,
    "Outstanding card dues must be whole, nonnegative rupees.");
  // Null with a zero balance means the card was already clear at the request.
  const cleared = duesCleared === null ? start : day(duesCleared, "duesCleared");
  if (cleared > stop) throw new RangeError("Dues cannot clear after closure or the calculation date.");
  if (outstandingDues > 0) return null;
  let due = Math.max(start, cleared);
  let remaining = RULES.card.days;
  while (remaining > 0) {
    due += 1;
    const date = new Date(due * DAY);
    const weekday = date.getUTCDay();
    const week = Math.ceil(date.getUTCDate() / 7);
    if (weekday === 0 || (weekday === 6 && (week === 2 || week === 4))) continue;
    if (NATIONAL_HOLIDAYS.includes(date.toISOString().slice(5, 10))) continue;
    remaining -= 1;
  }
  return due;
}

// The receipt uses this same net value at each step of the count-up.
// All amounts are already validated whole rupees.
export function remainingCompensation(days, rate, paid = 0) {
  return Math.max(0, days * rate - paid);
}

/**
 * Estimate delay compensation for one reviewed record, through the end of asOf.
 * resolved is the reversal or late credit, return, closure, or date the corrected
 * credit report was sent. paid is compensation only. For unverified facts,
 * pass resolutionKnown or compensationKnown as false with null or 0 as placeholders.
 * Sum outstanding only. A conditional gross is never a verified claim.
 */
export function calculate(record, asOf) {
  checkObject(record);
  const {
    id, type, date, resolved, paid, fault, lost, eligible, payee = "unknown",
    domestic = null, resolutionKnown = true, compensationKnown = true
  } = record;
  check(typeof id === "string" && id.trim().length > 0, "Record ID required.");
  check(typeof type === "string" && Object.hasOwn(RULES, type), "Unsupported case type.");
  check(Number.isSafeInteger(paid) && paid >= 0, "Compensation paid must be whole, nonnegative rupees.");
  check([true, false, null].includes(eligible), "Eligibility must be true, false or null.");
  check(typeof resolutionKnown === "boolean" && typeof compensationKnown === "boolean",
    "Specify whether resolution and compensation are known.");
  const papers = type === "papers";
  // The payment rules of the 2019 circular. All cover domestic transactions only.
  const upi = ["merchant", "transfer", "atm", "imps"].includes(type);
  const sent = type === "transfer" || type === "imps";
  if (upi) check([true, false, null].includes(domestic), "Domestic status must be true, false or null.");
  if (papers || "fault" in record) check(["bank", "other", "unknown"].includes(fault), "Invalid responsibility.");
  if (papers || "lost" in record) check(typeof lost === "boolean", "Specify whether originals were lost or damaged.");
  check(["sender", "beneficiary", "unknown"].includes(payee), "Invalid compensation recipient.");

  const today = day(asOf, "asOf");
  const start = day(date, "date");
  const stop = resolved === null ? today : day(resolved, "resolved");
  checkInterval(start, stop, today);

  const { days, rate, source } = RULES[type];
  const allowance = papers && lost ? 60 : days;
  const due = type === "card" ? cardDeadline(record, start, stop) : start + allowance;
  const daysLate = due === null ? 0 : Math.max(0, stop - due);
  const gross = daysLate * rate;
  const result = { dueDate: due === null ? null : iso(due), daysLate, rate, gross, source };
  const replacements = papers && lost && eligible === true && iso(start + 30) >= "2023-12-01"
    ? " Ask the bank to help obtain certified replacement copies and cover the costs." : "";

  function outcome(status, outstanding, reason, next) {
    return { ...result, status, outstanding, reason, next: next + replacements };
  }
  const uncertain = (reason, next) => outcome("uncertain", null, reason, next);
  function excluded(reason, next) {
    return { ...outcome("ineligible", 0, reason, next), gross: 0 };
  }

  if (eligible === false) {
    return excluded("The record does not meet this rule’s conditions.", "Ask the bank which process applies.");
  }
  if (upi && date < "2019-10-15") {
    return excluded("This payment predates the 15 October 2019 rule.", "Ask which earlier terms applied.");
  }
  if (upi && domestic === false) {
    return excluded("This rule covers payments where both parties were in India.", "Ask about the cross-border process.");
  }
  if (papers && iso(start + 30) < "2023-12-01") {
    return excluded("The original release deadline predates 1 December 2023.", "Check the earlier terms with the bank.");
  }
  if (papers && fault === "other") {
    return excluded("The delay was outside the bank’s control.", "Keep the bank’s written explanation.");
  }
  // Original commencement dates. RBI card directions ¶1(b), ¶8 and credit
  // information compensation circular ¶3 (six months after 26 October 2023).
  // https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=12300
  // https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=12554
  if (type === "card" && date < "2022-07-01") {
    return excluded("This request predates the 1 July 2022 closure rule.", "Check the terms with the issuer.");
  }
  if (type === "report" && date < "2024-04-26") {
    return excluded("This filing predates the 26 April 2024 framework.", "Check the earlier process with the bureau.");
  }
  if (type === "card" && due === null) {
    return excluded("The seven working days start only when the card dues are paid.", "Ask for a balance statement and keep proof of clearance.");
  }
  if (upi && domestic === null) {
    return uncertain("The payment location is unconfirmed.", type === "atm"
      ? "Confirm the ATM was in India and the account was Indian."
      : "Confirm that both parties were in India.");
  }
  if (!resolutionKnown || !compensationKnown) {
    const evidence = [];
    if (!resolutionKnown) evidence.push("whether and when the issue was resolved");
    if (!compensationKnown) evidence.push("how much separate compensation was credited, if any");
    return uncertain("The balance needs evidence.", `Confirm ${evidence.join(" and ")}.`);
  }
  if (eligible === null) {
    const next = {
      papers: "Confirm full repayment and the bank’s duty to release the documents.",
      merchant: "Confirm the debit and missing merchant confirmation. A purchase refund is a different case.",
      transfer: "Confirm the debit and check when the beneficiary was credited or the money reversed.",
      atm: "Confirm the debit and that the ATM did not give you the cash.",
      imps: "Confirm the debit and check when the beneficiary was credited or the money reversed.",
      card: "Confirm the closure request and when the card balance was cleared.",
      report: "Confirm a request to correct credit information. Check the exclusions in paragraph 35(12), including disputes pending or decided in another forum."
    }[type];
    return uncertain("Eligibility needs evidence.", next);
  }
  if (!daysLate) {
    const open = resolved === null;
    return outcome("on-time", 0,
      open ? "The compensation period has not started." : "Resolved within the allowed period.",
      open ? "Check again after the deadline." : "Keep the resolution record.");
  }
  if (papers && fault === "unknown") {
    return uncertain("Compensation depends on the bank causing the delay.", "Request the bank’s written reason for the delay.");
  }
  if (sent && payee === "unknown") {
    return uncertain("The compensation recipient is unconfirmed.", "Ask whether the delay was in initiation or beneficiary credit.");
  }

  const outstanding = remainingCompensation(daysLate, rate, paid);
  if (!outstanding) {
    return outcome("paid", 0, "Recorded compensation covers the delay so far.",
      resolved === null ? "Check again if the delay continues." : "Keep proof of the compensation credit.");
  }
  const reason = {
    merchant: "The failed merchant payment exceeded the five-day reversal period.",
    transfer: payee === "sender" ? "The sender qualifies for the initiation delay." : "The beneficiary qualifies for the credit delay.",
    atm: "The failed cash withdrawal was not reversed within five days.",
    imps: payee === "sender" ? "The sender qualifies for the initiation delay." : "The beneficiary qualifies for the credit delay.",
    papers: `The bank caused a delay beyond the ${allowance}-day document period.`,
    card: "The estimated seven working days passed. Other bank holidays may change the deadline.",
    report: "The credit correction took over 30 days. This is one total across the bank and bureau."
  }[type];
  const next = {
    papers: "Request the outstanding compensation in writing.",
    card: "Verify the issuer’s holiday calendar and request the outstanding compensation.",
    report: "Ask for the bank and bureau shares. Check for payment within five working days of resolution."
  }[type] ?? "Check for an automatic compensation credit separate from the principal. Complain if missing.";
  return outcome("eligible", outstanding, reason, next);
}

/** RBI Ombudsman Scheme 2026 §10. This checks timing only. */
export function escalation(complaint, asOf) {
  checkObject(complaint);
  const { received, reply = null, dissatisfied = null, waitDays = 30 } = complaint;
  const today = day(asOf, "asOf");
  check(Number.isSafeInteger(waitDays) && waitDays >= 0, "Invalid response period.");
  check([true, false, null].includes(dissatisfied), "Invalid reply assessment.");
  if (received === null) {
    check(reply === null && dissatisfied !== true, "A reply requires proof of complaint receipt.");
    return { status: "complain-first", deadline: null, reason: "Complain to the bank first. Keep proof of receipt." };
  }
  const start = day(received, "received");
  const last = reply === null ? start : day(reply, "reply");
  checkInterval(start, last, today);
  check(reply !== null || dissatisfied !== true, "An unsatisfactory reply requires a reply date.");
  if (asOf < "2026-07-01") {
    return { status: "uncertain", deadline: null, reason: "Check the scheme in force before 1 July 2026." };
  }

  const due = start + Math.max(30, waitDays);
  const deadline = iso(Math.max(due, last) + 90);
  // Filing opens the day after the wait ends, or earlier if a reply arrives first.
  const first = iso(reply === null ? due + 1 : Math.min(last, due + 1));
  if (reply !== null && dissatisfied === false) {
    return { status: "resolved", deadline, reason: "The bank’s reply resolved the complaint." };
  }
  if (asOf > deadline) {
    return { status: "expired", first, deadline, reason: deadline < "2026-07-01"
      ? "This period ended before the 2026 scheme began. Ask the RBI contact centre whether your older complaint can still be filed."
      : "The ordinary 90-day filing period has passed." };
  }
  if (reply !== null && dissatisfied === null) {
    return { status: "uncertain", deadline, reason: "Confirm whether the bank’s reply resolved your complaint." };
  }
  if (reply === null && today <= due) {
    return { status: "waiting", first, deadline, reason: `Allow the bank through ${iso(due)} to reply.` };
  }
  return { status: "ready", first, deadline, reason: "Timing allows escalation. Check the other filing conditions." };
}
