import { selection, refreshDate } from './bank-ui.js';
import { modelOptions, verifyStatement } from './agent.js';

const byId = id => document.getElementById(id);
const run = byId('run');
const settings = byId('settings');
const stop = byId('stop');
const sample = byId('sample');
const result = byId('result');
const dialog = byId('provider');
const form = dialog.querySelector('form');
const error = byId('error');

// A password box makes browsers offer to save the key, so mask a text box where CSS can.
if (CSS.supports('-webkit-text-security', 'disc')) {
  byId('key').type = 'text';
  byId('key').classList.add('secret');
}

let config = null;
let router = null;
let siteMode = '';
let active = null;

function report(text, state = '') {
  result.dataset.state = state;
  result.textContent = text;
}

function setConfig(value) {
  config = value;
  byId('mode').textContent = value ? 'Your model at ' + new URL(value.url).host : siteMode;
  report('');
}

settings.addEventListener('click', () => {
  if (config) {
    byId('router').value = config.url;
    byId('model').value = config.model;
    // Always require a fresh key when switching providers.
    byId('key').placeholder = 'Re-enter key to apply changes';
  }
  error.textContent = '';
  dialog.showModal();
});

byId('dismiss').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => {
  form.reset();
  byId('key').placeholder = '';
});

function reset() {
  stopCheck();
  form.reset();
  setConfig(null);
  dialog.close();
}

byId('use-default').addEventListener('click', reset);
window.addEventListener('pagehide', reset);
form.addEventListener('submit', event => {
  event.preventDefault();
  const next = {
    url: byId('router').value.trim(),
    model: byId('model').value.trim(),
    key: byId('key').value.trim()
  };
  try {
    modelOptions(next, router);
    setConfig(next);
    dialog.close();
  } catch {
    error.textContent = 'Choose a separate HTTPS provider URL without credentials or query parameters. Check the model and key.';
  }
});

function setBusy(busy) {
  run.disabled = settings.disabled = sample.disabled = busy;
  run.hidden = busy;
  stop.hidden = !busy;
}

function stopCheck() {
  if (!active) return;
  active.abort();
  active = null;
  setBusy(false);
}

function statementChanged() {
  const running = Boolean(active);
  stopCheck();
  report(running ? 'The statement changed. Run the agent again to verify these records.' : '');
}

sample.addEventListener('change', statementChanged);
sample.addEventListener('statementchange', statementChanged);
stop.addEventListener('click', () => {
  stopCheck();
  report('Verification stopped.');
  run.focus({ preventScroll: true });
});

run.addEventListener('click', async () => {
  refreshDate();
  const selected = selection();
  const check = new AbortController();
  active = check;
  setBusy(true);
  stop.focus({ preventScroll: true });
  report('Checking both records…');
  try {
    const { success, limited } = await verifyStatement(selected, config, router, check.signal);
    refreshDate();
    if (active !== check) return;
    if (success) {
      report('Verified both records against the statement. ' +
        selected.map(s => s.ref).join(' and ') + ' match.', 'success');
    } else if (limited) {
      report('The model has reached its limit. Try again later or change model settings.', 'error');
    } else {
      report('Could not verify both records. Check your connection and model settings, then try again.', 'error');
    }
  } catch {
    if (active === check) report('The agent is unavailable. You can still use the statement above.', 'error');
  } finally {
    if (active === check) {
      const restoreFocus = document.activeElement === stop;
      active = null;
      setBusy(false);
      if (restoreFocus) run.focus({ preventScroll: true });
    }
  }
});

async function loadSettings() {
  settings.disabled = true;
  try {
    const response = await fetch('./agent-manifest.json');
    if (!response.ok) throw new Error();
    router = (await response.json()).llm_router;
    if (router.mock && router.base_url === 'browser://mock') {
      siteMode = 'Scripted demo · Runs locally without AI';
    } else if (router.publisher_funded && !router.mock) {
      siteMode = 'Free AI via ' + new URL(router.base_url).host + ' · Usage limits apply';
    } else {
      throw new Error();
    }
    byId('default-description').textContent = siteMode;
    setConfig(null);
    settings.disabled = run.disabled = false;
  } catch {
    byId('mode').textContent = 'Agent unavailable. The statement still works.';
  }
}
loadSettings();
