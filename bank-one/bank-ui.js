import { bank, dateLabel, indianDay, lookup } from './records.js';

const date = document.querySelector('time');
const select = document.querySelector('#sample');
const articles = document.querySelectorAll('article');
const copied = document.querySelector('#copied');
const unknown = document.querySelector('#unknown');
document.querySelector('#customer').textContent = bank.customer;

for (const [ref, label] of Object.entries(bank.sections[0].samples)) {
  select.add(new Option(label, ref));
}

export function selection() {
  return bank.sections.map((section, index) => ({
    ...section, ref: index === 0 ? select.value : Object.keys(section.samples)[0]
  }));
}

// The desk links here with "#" and the reference it checked.
function showLinkedSample() {
  const ref = location.hash.slice(1);
  const known = bank.sections.some(section => Object.hasOwn(section.samples, ref));
  unknown.hidden = !ref || known;
  select.value = Object.hasOwn(bank.sections[0].samples, ref) ? ref : select.options[0].value;
}

// These positions refer to the labels already defined by the statement fixture.
// Display the two principal dates together and keep every remaining field in order.
const milestones = { payment: [2, 3], card: [0, 3], loan: [1, 2], report: [1, 2] };

function field([label, value]) {
  const row = document.createElement('div');
  const term = document.createElement('dt');
  term.textContent = label;
  const detail = document.createElement('dd');
  detail.textContent = value;
  row.append(term, detail);
  return row;
}

let copyVersion = 0;
let feedbackTimer;
function clearFeedback() {
  copyVersion++;
  clearTimeout(feedbackTimer);
  copied.textContent = '';
  for (const button of document.querySelectorAll('.copy')) {
    delete button.dataset.feedback;
    button.querySelector('.feedback').textContent = '';
  }
}

function render() {
  const now = new Date();
  date.dateTime = indianDay(now);
  date.textContent = dateLabel(date.dateTime);
  clearFeedback();
  selection().forEach(({ kind, title, ref, rows, status }, i) => {
    const record = lookup(kind, ref, now);
    const article = articles[i];
    article.querySelector('h3').textContent = title;
    if (location.hash.slice(1) === ref) article.setAttribute('aria-current', 'true');
    else article.removeAttribute('aria-current');
    const badge = article.querySelector('.badge');
    badge.textContent = status(record);
    const resolved = Boolean(record.reversed_on || record.closed_on ||
      record.papers_returned_on || record.resolved_on);
    badge.classList.toggle('resolved', resolved);
    article.querySelector('code').textContent = ref;
    const copy = article.querySelector('.copy');
    copy.setAttribute('aria-label', 'Copy ' + ref);
    copy.title = 'Copy reference ' + ref;
    const fields = rows(record, ref).map(field);
    const timeline = article.querySelector('.timeline');
    const dates = milestones[kind];
    timeline.classList.toggle('resolved', resolved);
    timeline.replaceChildren(...dates.map(index => fields[index]));
    article.querySelector('.ledger').replaceChildren(...fields.filter((_, index) => !dates.includes(index)));
  });
}

for (const button of document.querySelectorAll('.copy')) {
  button.addEventListener('click', async () => {
    const code = button.querySelector('code');
    const ref = code.textContent;
    clearFeedback();
    const version = copyVersion;
    try {
      await navigator.clipboard.writeText(ref);
      if (version !== copyVersion) return;
      button.dataset.feedback = 'success';
      button.querySelector('.feedback').textContent = 'Copied';
      copied.textContent = ref + ' copied. Paste it into Owed.';
      feedbackTimer = setTimeout(clearFeedback, 2800);
    } catch {
      if (version !== copyVersion) return;
      const range = document.createRange();
      range.selectNodeContents(code);
      window.getSelection().removeAllRanges();
      window.getSelection().addRange(range);
      button.dataset.feedback = 'manual';
      button.querySelector('.feedback').textContent = 'Copy manually';
      copied.textContent = 'Copy ' + ref + ' manually to use it in Owed.';
    }
  });
}

select.addEventListener('change', () => {
  unknown.hidden = true;
  // A copied link should open the same public sample that is being displayed.
  history.replaceState(null, '', '#' + select.value);
  render();
});
showLinkedSample();
render();

// A tab left open across midnight should display the new day's dates.
export function refreshDate() {
  if (date.dateTime !== indianDay()) {
    render();
    select.dispatchEvent(new Event('statementchange'));
  }
}
window.addEventListener('hashchange', () => { showLinkedSample(); render(); select.dispatchEvent(new Event('statementchange')); });
window.addEventListener('pageshow', refreshDate);
document.addEventListener('visibilitychange', refreshDate);
setInterval(refreshDate, 60_000);
