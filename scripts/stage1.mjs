// npm run check:stage1 [-- --scripted-only] [-- --ipv4] [-- --funded] [-- --chrome <path>] [-- --only owed|bank-one|bank-two]
//
// Runs the organisers' Stage 1 conformance check (conformance/check_site.mjs in
// the official agentic-web repository) against the three local sites and prints
// a short summary. It starts and stops its own local servers, so stop any
// running `npm run dev` first (it uses the same ports).
//
// The checker is looked for in, in this order: the folder named by the
// CONFORMANCE_DIR variable, ../agentic-web/conformance and
// ../agentic-web-validator/conformance. It needs Chrome or Chromium. An optional
// CONFORMANCE_OPENAI_API_KEY (or another provider's key, see the checker's
// README) lets it make its one real model request. That key goes only to the
// checker, never into this project's files.
//
// --funded serves the sites on spare ports with the manifests rewritten as if a
// funded Worker existed at a made-up address. It is only a way to see how the
// checker treats that setup. The normal setup (browser://mock default) is the
// one we submit.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { access } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { handlerFor, start } from './dev.mjs';
import { ROOT, SITES } from '../proxy/stage.mjs';

const args = process.argv.slice(2);
const flag = name => args.includes(name);
const option = name => {
  const at = args.indexOf(name);
  return at === -1 ? undefined : args[at + 1];
};
const known = ['--funded', '--chrome', '--only', '--ipv4', '--scripted-only'];
for (const [i, arg] of args.entries()) {
  if (arg.startsWith('--') && !known.includes(arg)) fail('Unknown option ' + arg);
  if (['--chrome', '--only'].includes(args[i - 1]) && arg.startsWith('--')) fail('Missing value for ' + args[i - 1]);
}
const only = option('--only');
if (only && !SITES.includes(only)) fail('--only must be one of ' + SITES.join(', '));

function fail(message) {
  console.error(message);
  process.exit(2);
}

async function findChecker() {
  const candidates = [process.env.CONFORMANCE_DIR, join(ROOT, '../agentic-web/conformance'),
    join(ROOT, '../agentic-web-validator/conformance')].filter(Boolean).map(path => resolve(path));
  for (const folder of candidates) {
    try {
      await access(join(folder, 'check_site.mjs'));
      return folder;
    } catch { /* try the next place */ }
  }
  fail('Could not find conformance/check_site.mjs. Export the main branch of cognizant-ai-labs/agentic-web ' +
    'next to this folder (see docs/Stage1-Notes.md) or set CONFORMANCE_DIR to its conformance folder.');
}

async function findChrome() {
  const given = option('--chrome') || process.env.CHROME;
  if (given) return given;
  if (process.platform !== 'win32') return undefined;
  for (const path of ['C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']) {
    try {
      await access(path);
      return path;
    } catch { /* try the next place */ }
  }
  return undefined;
}

async function serveFunded(ipv4) {
  // .invalid is reserved and can never belong to anyone.
  const router = 'https://owed-proxy.stage1-test.invalid/v1';
  const origins = ['http://127.0.0.1:9080', 'http://localhost:9081', ipv4 ? 'http://localhost:9083' : 'http://[::1]:9083'];
  const config = { origins, proxy: router, local: true };
  const servers = [];
  for (const [index, site] of SITES.entries()) {
    const url = new URL(origins[index]);
    const hosts = url.hostname === 'localhost' ? (ipv4 ? ['127.0.0.1'] : ['127.0.0.1', '::1']) : [url.hostname.replace(/[\[\]]/g, '')];
    const handler = await handlerFor(site, config);
    for (const host of hosts) {
      const server = createServer(handler);
      servers.push(server);
      server.listen({ host, port: Number(url.port) });
      await once(server, 'listening');
    }
  }
  return {
    origins,
    close() {
      for (const server of servers) {
        server.close();
        server.closeAllConnections();
      }
    }
  };
}

function run(checker, origin, chrome) {
  const options = [join(checker, 'check_site.mjs'), origin + '/', '--local-site'];
  if (flag('--scripted-only')) options.push('--scripted-only');
  if (chrome) options.push('--chrome', chrome);
  return new Promise(done => {
    const child = spawn(process.execPath, options, { cwd: dirname(checker), stdio: ['ignore', 'pipe', 'pipe'] });
    let text = '';
    child.stdout.on('data', chunk => { text += chunk; });
    child.stderr.on('data', chunk => { text += chunk; });
    child.on('close', code => done({ code, text }));
  });
}

// Print the result line and every check that is not a plain PASS or INFO.
function summarize(site, origin, { code, text }) {
  const lines = text.split(/\r?\n/);
  const result = lines.find(line => line.startsWith('Result:')) ?? '(no result line, exit code ' + code + ')';
  console.log('\n' + site.padEnd(10) + origin + '/');
  console.log('  ' + result);
  const status = /^(PASS|INFO|WARN|FAIL|REVIEW)\s+([A-Z]\d+)\s/;
  for (let i = 0; i < lines.length; i++) {
    const match = status.exec(lines[i]);
    if (!match || ['PASS', 'INFO'].includes(match[1])) continue;
    console.log('  ' + lines[i].trim());
    for (let j = i + 1; j < lines.length && lines[j].startsWith('  ') && !status.test(lines[j]); j++) {
      console.log('    ' + lines[j].trim().slice(0, 400));
    }
  }
  return code === 0 && result.startsWith('Result: PASS');
}

const checker = await findChecker();
const chrome = await findChrome();
let servers;
try {
  servers = flag('--funded') ? await serveFunded(flag('--ipv4')) : await start({ ipv4: flag('--ipv4') });
} catch (error) {
  console.error(error.message);
  if (error.code === 'EADDRINUSE') console.error('Stop the running servers first (for example the terminal running npm run dev).');
  process.exit(2);
}
console.log('Stage 1 checker: ' + checker);
console.log('Chrome: ' + (chrome ?? '(let the checker look for it)'));
console.log(flag('--funded') ? 'Setup: funded-manifest test (not the one we submit)' : 'Setup: browser://mock default with the key field (the one we submit)');
if (flag('--scripted-only')) console.log('Local scripted checks only. This skips live provider verification.');
let allPass = true;
try {
  for (const [index, site] of SITES.entries()) {
    if (only && site !== only) continue;
    const origin = servers.origins[index];
    console.log('\nChecking ' + site + ' (this takes a minute or two)...');
    allPass = summarize(site, origin, await run(checker, origin, chrome)) && allPass;
  }
} finally {
  servers.close();
}
console.log('\n' + (allPass ? (flag('--scripted-only') ? 'All checked sites passed scripted checks. Live provider verification was skipped.' : 'All checked sites PASS Stage 1.') : 'At least one site did not PASS. See the lines above.'));
process.exitCode = allPass ? 0 : 1;
