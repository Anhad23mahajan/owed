// Creates static Cloudflare Pages folders. This script never deploys or reads credentials.
import { mkdir, readdir, readFile, writeFile, lstat, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ORIGINS, DEV_ORIGINS, MODEL, LOCAL_WORKER } from './config.mjs';

export const ROOT = resolve(import.meta.dirname, '..');
export const SITES = ['owed', 'bank-one', 'bank-two'];
const NETWORKS = ['owed_desk', 'demo_bank_one', 'demo_bank_two'];
// Fixed strings in the source trees. For alternate Pages URLs update ORIGINS in
// config.mjs so the Worker CORS policy and the deployed sites change together.
const SOURCES = ['https://owed-desk.pages.dev', 'https://owed-bank-one.pages.dev', 'https://owed-bank-two.pages.dev'];

export function settings({ local = false, ipv4 = false, offline = false, proxy = '', origins = ORIGINS } = {}) {
  if (local) {
    origins = [DEV_ORIGINS[0], DEV_ORIGINS[1], DEV_ORIGINS[ipv4 ? 3 : 2]];
  } else if (origins.length !== 3 || new Set(origins).size !== 3 ||
    !origins.every(url => /^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.pages\.dev$/.test(url))) {
    throw new Error('Use three distinct HTTPS Pages origins in proxy/config.mjs, without paths.');
  }
  if (offline && proxy) throw new Error('Unset OWED_PROXY_URL before using --offline.');
  // Never interpolate tokens, query strings or unvalidated URLs into public files.
  if (local) {
    if (proxy && proxy !== LOCAL_WORKER + '/v1') throw new Error('For local testing use OWED_PROXY_URL=' + LOCAL_WORKER + '/v1.');
  } else if (!offline && !/^https:\/\/[a-z0-9][a-z0-9-]*\.[a-z0-9][a-z0-9-]*\.workers\.dev\/v1$/.test(proxy)) {
    throw new Error('Set OWED_PROXY_URL to your HTTPS Worker URL ending in .workers.dev/v1, or explicitly use --offline.');
  }
  return { origins, proxy, local };
}

function configureManifest(source, proxy) {
  const manifest = JSON.parse(source);
  const router = manifest.llm_router;
  if (router?.mock !== true || router.base_url !== 'browser://mock') throw new Error('Expected a local mock source manifest.');
  const byok = new URL(router.byok_router);
  if (byok.protocol !== 'https:' || byok.username || byok.password || byok.search || byok.hash ||
      (proxy && new URL(proxy).origin === byok.origin)) {
    throw new Error('BYOK requires an independent HTTPS provider.');
  }
  if (!proxy) return source;
  manifest.llm_router = { base_url: proxy, publisher_funded: true, mock: false, byok_router: router.byok_router };
  manifest.deployment.browser_mock = false;
  return JSON.stringify(manifest, null, 2) + '\n';
}

// Both deployment and local development use the exact same URL substitutions.
// The runtime, licences, fonts and other binary assets stay byte-identical.
export function transform(file, bytes, { origins, proxy, local }) {
  if (file.startsWith('runtime/') || !(file === '_headers' || /\.(js|mjs|json|hocon|html|css|svg)$/.test(file))) return bytes;
  let text = bytes.toString('utf8').replace(/https:\/\/owed-(?:desk|bank-one|bank-two)\.pages\.dev/g,
    source => origins[SOURCES.indexOf(source)]);
  if (file === 'agent-manifest.json') text = configureManifest(text, proxy);
  if (local && proxy && (file === '_headers' || file === 'index.html')) {
    text = text.replaceAll("connect-src 'self' https:", "connect-src 'self' " + LOCAL_WORKER + ' https:');
  }
  // Local test addresses use plain http. Deployed sites keep https only.
  if (local && (file === '_headers' || file === 'index.html')) {
    text = text.replace(/((?:connect|frame)-src[^;"]*?) https:/g, '$1 https: http:');
  }
  return Buffer.from(text, 'utf8');
}

function isAsset(file) {
  if (file.startsWith('.well-known/')) return /^\.well-known\/nsdeploy(-agent)?\.json$/.test(file);
  if (file.split('/').some(part => part.startsWith('.') || ['tests','node_modules'].includes(part))) return false;
  if (/^(runtime|bridge)\//.test(file)) return /\.(js|mjs|html|json|md|txt)$/.test(file) || file === 'runtime/LICENSE';
  return /^([a-zA-Z0-9_-]+\.(js|mjs|html|css|woff2|png|svg|ico|hocon)|\w+\.network\.json|agent-manifest\.json|agent-mcp\.json|links\.json|[a-z-]+-LICENSE|_headers)$/.test(file)
    && !/^(_worker|wrangler)\./.test(file);
}

// Directory entries come from the filesystem only. Request paths never become disk paths.
export async function snapshot(root, site, config) {
  const index = SITES.indexOf(site);
  if (index === -1) throw new Error('Unknown site.');
  const folder = join(root, site);
  if (!(await lstat(folder)).isDirectory()) throw new Error('Expected a site directory.');
  const files = new Map();
  async function visit(directory) {
    for (const item of await readdir(join(folder, directory), { withFileTypes: true })) {
      const file = directory + item.name;
      if (item.isDirectory() && ['.well-known','runtime','bridge','runtime/generated'].includes(file)) {
        await visit(file + '/');
      } else if (item.isFile() && isAsset(file)) {
        files.set(file, transform(file, await readFile(join(folder, file)), config));
      }
    }
  }
  await visit('');
  const network = NETWORKS[index];
  const required = ['index.html', 'agent-manifest.json', 'agent-mcp.json', 'links.json', '_headers',
    '.well-known/nsdeploy.json', '.well-known/nsdeploy-agent.json', 'bridge/action-bridge.html',
    'bridge/agent-manifest.json', 'site-actions.js', 'runtime/index.js', 'runtime/sandbox-worker.js',
    network + '.network.json', network + '.hocon'];
  if (index !== 0) required.push('bridge/bridge-actions.js');
  for (const file of required) if (!files.has(file)) throw new Error(site + ' is missing ' + file + '.');
  const manifest = JSON.parse(files.get('agent-manifest.json'));
  const definition = JSON.parse(files.get(network + '.network.json'));
  if (manifest.networks[0]?.name !== network || manifest.networks[0].hocon !== './' + network + '.network.json' ||
      definition.llm_config?.model_name !== MODEL || manifest.peer_policy?.mode !== 'closed') {
    throw new Error('Check the model, network and closed peer policy for ' + site + '.');
  }
  if (index === 0) {
    const peers = manifest.allowed_peers;
    if (peers?.length !== 2 || !config.origins.slice(1).every(origin => peers.includes(origin))) {
      throw new Error('The desk must name both bank origins as its only peers.');
    }
  } else if (!files.get('bridge/bridge-actions.js').includes(config.origins[0])) {
    throw new Error('Check the allowed desk origin on ' + site + '.');
  }
  return files;
}

// Overwrite only generated project folders. Refuse an unrelated or symlinked build directory.
const GENERATED = '# Owed generated static sites. Do not edit or commit.\n*\n';
export async function stage(root, config, includeDesk = false) {
  if (config.local) throw new Error('Local test origins cannot be deployed.');
  const sites = includeDesk ? SITES : SITES.slice(1);
  const snapshots = await Promise.all(sites.map(site => snapshot(root, site, config)));
  const output = join(root, 'build');
  try {
    await mkdir(output);
    await writeFile(join(output, '.gitignore'), GENERATED, { flag: 'wx' });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    if (!(await lstat(output)).isDirectory() ||
        await readFile(join(output, '.gitignore'), 'utf8').catch(() => '') !== GENERATED) {
      throw new Error('A different build/ already exists. Move it aside before staging.');
    }
  }
  for (const [i, site] of sites.entries()) {
    const target = join(output, site);
    await rm(target, { recursive: true, force: true });
    for (const [file, bytes] of snapshots[i]) {
      const path = join(target, file);
      await mkdir(resolve(path, '..'), { recursive: true });
      await writeFile(path, bytes, { flag: 'wx' });
    }
  }
  return sites;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    if (args.some(arg => !['--offline','--desk'].includes(arg))) throw new Error('Usage: node proxy/stage.mjs [--offline] [--desk]');
    const config = settings({ proxy: process.env.OWED_PROXY_URL, offline: args.includes('--offline') });
    const sites = await stage(ROOT, config, args.includes('--desk'));
    console.log(config.proxy ? 'Publisher-funded router configured.' : 'Offline mode. No funded model is active.');
    for (const site of sites) console.log('Ready for Pages at build/' + site + '  →  ' + config.origins[SITES.indexOf(site)]);
    console.log('No sites have been deployed.');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
