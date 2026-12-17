import { bank, dateLabel, indianDay, lookup } from './records.js';

const date = document.querySelector('time');
const select = document.querySelector('#sample');
const articles = document.querySelectorAll('article');
const copied = document.querySelector('#copied');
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
  if (Object.hasOwn(bank.sections[0].samples, ref)) select.value = ref;
}

function render() {
  const now = new Date();
  date.dateTime = indianDay(now);
  date.textContent = dateLabel(date.dateTime);
  copied.textContent = '';
  selection().forEach(({ kind, title, ref, rows, status }, i) => {
    const record = lookup(kind, ref, now);
    const article = articles[i];
    article.querySelector('h3').textContent = title;
    const badge = article.querySelector('.badge');
    badge.textContent = status(record);
    badge.classList.toggle('resolved', Boolean(record.reversed_on || record.closed_on ||
      record.papers_returned_on || record.resolved_on));
    article.querySelector('code').textContent = ref;
    article.querySelector('button').setAttribute('aria-label', 'Copy ' + ref);
    const fields = rows(record, ref).map(([label, value]) => {
      const row = document.createElement('div');
      const term = document.createElement('dt');
      term.textContent = label;
      const detail = document.createElement('dd');
      detail.textContent = value;
      row.append(term, detail);
      return row;
    });
    article.querySelector('dl').replaceChildren(...fields);
  });
}

for (const button of document.querySelectorAll('.copy')) {
  button.addEventListener('click', async () => {
    const code = button.querySelector('code');
    const ref = code.textContent;
    try {
      await navigator.clipboard.writeText(ref);
      copied.textContent = ref + ' copied. Paste it into Owed.';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(code);
      window.getSelection().removeAllRanges();
      window.getSelection().addRange(range);
      copied.textContent = 'Copy ' + ref + ' manually to use it in Owed.';
    }
  });
}

select.addEventListener('change', render);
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
