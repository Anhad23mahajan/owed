import { calculate } from "./rules.js";

const byId = id => document.getElementById(id);
const form = document.querySelector("form");
const fields = form.elements;
const table = document.querySelector("table");
const tbody = table.tBodies[0];
const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const indianDay = new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const offset = days => new Date(Date.parse(indianDay) - days * 86_400_000).toISOString().slice(0, 10);
const date = input => new Date(input).toLocaleDateString("en-IN", {
  day: "numeric", month: "short", year: "numeric", timeZone: "UTC"
});
const statuses = {
  eligible: "Outstanding", uncertain: "Needs evidence", "on-time": "Within time",
  paid: "Paid", ineligible: "Excluded"
};
const prompts = {
  merchant: ["Debit date", "Was money taken without confirmation at the shop?", "Reversal date"],
  transfer: ["Debit date", "Was the transfer debited without timely credit?", "Reversal or beneficiary credit date"],
  papers: ["Full repayment date", "Was the bank required to return the original property papers?", "Papers returned on"],
  card: ["Closure request date", "Did the issuer receive a valid closure request?", "Card closed on"],
  report: ["Initial complaint date", "Did you ask a lender or credit bureau to correct wrong credit information? Answer No for score or lending decisions alone, disputes under Section 18 of CICRA, or cases pending or decided by a court, consumer commission, tribunal or other forum.", "Corrected report sent on"]
};
const entries = [];

function setOptional(name, show) {
  fields[name].disabled = !show;
  fields[name].parentElement.hidden = !show;
}

function sync() {
  const type = fields.type.value;
  const [start, condition, end] = prompts[type];
  byId("start").textContent = start;
  byId("condition").textContent = condition;
  byId("end").textContent = end;
  for (const group of form.querySelectorAll("fieldset")) {
    const show = group.id === "payment" ? ["merchant", "transfer"].includes(type) : group.id === type;
    group.hidden = group.disabled = !show;
  }
  setOptional("duesCleared", type === "card" && fields.balance.value === "later");
  setOptional("outstandingDues", type === "card" && fields.balance.value === "unpaid");
  setOptional("resolved", fields.resolution.value === "done");
  setOptional("paid", fields.compensation.value === "paid");
  fields.resolved.min = fields.duesCleared.min = fields.date.value;
  byId("error").textContent = "";
}

function readCase() {
  const values = Object.fromEntries(new FormData(form));
  const fact = value => value === "unknown" ? null : value === "yes";
  const record = {
    id: values.type + "-" + values.date,
    type: values.type,
    date: values.date,
    eligible: fact(values.eligible),
    resolutionKnown: values.resolution !== "unknown",
    resolved: values.resolved || null,
    compensationKnown: values.compensation !== "unknown",
    paid: Number(values.paid || 0)
  };
  if (values.domestic) record.domestic = fact(values.domestic);
  if (values.payee) record.payee = values.payee;
  if (values.type === "papers") {
    record.lost = fact(values.lost);
    record.fault = values.fault;
  }
  if (values.type === "card") {
    record.duesCleared = values.duesCleared || null;
    record.outstandingDues = Number(values.outstandingDues || 0);
  }
  return record;
}

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function render() {
  const empty = entries.length === 0;
  byId("sample").hidden = byId("empty").hidden = !empty;
  byId("review").hidden = byId("clear").hidden = table.hidden = empty;
  byId("through").textContent = "Through " + date(indianDay) + " · India";
  tbody.replaceChildren();
  let total = 0;
  let pending = 0;
  for (const [index, { record, result }] of entries.entries()) {
    const { type } = record;
    const title = Array.from(fields.type.options).find(option => option.value === type).textContent;
    const row = tbody.insertRow();
    row.insertCell().append(element("strong", title), element("small", date(record.date)));
    row.insertCell().textContent = result.dueDate ? date(result.dueDate) : "After clearance";
    const amount = result.outstanding === null ? "Pending" : money.format(result.outstanding);
    row.insertCell().append(element("strong", amount), element("small", statuses[result.status]));

    const detail = tbody.insertRow().insertCell();
    detail.colSpan = 3;
    const math = result.status === "eligible" || result.status === "paid"
      ? result.daysLate + " late days × " + money.format(result.rate) + " less " + money.format(record.paid) + " paid. "
      : "";
    detail.append(element("p", math + result.reason + " " + result.next));
    const rule = element("a", "View RBI rule ↗");
    rule.href = result.source;
    rule.target = "_blank";
    rule.rel = "noopener noreferrer";
    const remove = element("button", "Remove");
    remove.setAttribute("aria-label", "Remove " + title + " from " + date(record.date));
    remove.onclick = () => {
      entries.splice(index, 1);
      render();
      byId("results").focus();
    };
    detail.append(rule, remove);
    total += result.outstanding ?? 0;
    if (result.outstanding === null) pending++;
  }
  byId("total").textContent = empty ? "—" : pending === entries.length ? "Pending" : money.format(total);
  byId("summary").textContent = empty ? "" : pending
    ? "Cases needing evidence are excluded from the total (" + pending + ")."
    : "The total deducts compensation already received.";
}

function add(record) {
  if (entries.some(entry => entry.record.type === record.type && entry.record.date === record.date)) {
    throw new Error("This type and date are already listed. Remove the earlier case to replace it.");
  }
  entries.push({ record, result: calculate(record, indianDay) });
}

byId("sample").onclick = () => {
  const common = { paid: 0, eligible: true, resolved: null };
  add({ ...common, id: "PAY-1001", type: "merchant", date: offset(9), domestic: true });
  add({ ...common, id: "LOAN-3001", type: "papers", date: offset(40), fault: "bank", lost: false });
  render();
  byId("results").focus();
};

byId("clear").onclick = () => {
  entries.length = 0;
  render();
  byId("sample").focus();
};

form.onchange = event => {
  if (event.target === fields.type) {
    const selection = fields.type.value;
    form.reset();
    fields.type.value = selection;
  }
  sync();
};

form.onsubmit = event => {
  event.preventDefault();
  try {
    add(readCase());
    form.reset();
    sync();
    render();
    byId("results").focus();
  } catch (error) {
    byId("error").textContent = error.message;
  }
};

for (const input of form.querySelectorAll("input[type=date]")) input.max = indianDay;
sync();
render();
