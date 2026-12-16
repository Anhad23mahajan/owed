// npm run dev [-- --ipv4]. Keeps each site's private origin separate.
import { createServer } from 'node:http';
import { once } from 'node:events';
import { readFile, realpath } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT, SITES, settings, snapshot, transform } from '../proxy/stage.mjs';

const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.hocon': 'text/plain',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.ico': 'image/x-icon'
};

// Match the small subset of Pages _headers syntax used by the three sites.
export function headersFor(source, file) {
  const headers = { 'Cache-Control': 'no-store' };
  let active = false;
  for (const line of source.toString().split(/\r?\n/)) {
    if (line.startsWith('/')) active = line === '/*' || line === '/' + file;
    else if (active && /^\s+[^:]+:/.test(line)) {
      const [key, ...value] = line.trim().split(':');
      headers[key] = value.join(':').trim();
    }
  }
  return headers;
}

export async function handlerFor(site, config) {
  if (!config.local) throw new Error('The dev server only supports local origins.');
  const files = await snapshot(ROOT, site, config);
  const folder = await realpath(join(ROOT, site));
  const expected = new URL(config.origins[SITES.indexOf(site)]);
  return async (req, res) => {
    const fail = (status, text) => {
      res.writeHead(status, { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain' });
      res.end(text);
    };
    if (req.headers.host !== expected.host) return fail(403, 'Open the site using ' + expected.origin);
    if (req.method !== 'GET' && req.method !== 'HEAD') return fail(405, 'Only GET and HEAD are allowed.');
    // Only public asset names from the snapshot qualify, never a local path or a secret.
    const route = req.url.split('?')[0];
    const file = route === '/' ? 'index.html' : route.slice(1);
    if (!route.startsWith('/') || !files.has(file) || file === '_headers') return fail(404, 'File not found.');
    try {
      // Existing source files can change between refreshes. Restart when adding new assets.
      const diskFile = join(folder, file);
      if (await realpath(diskFile) !== diskFile) return fail(404, 'File not found.');
      const data = transform(file, await readFile(diskFile), config);
      const type = MIME[extname(file)] ?? 'text/plain';
      res.writeHead(200, {
        ...headersFor(files.get('_headers'), file),
        'Content-Type': type + (type.startsWith('text/') ? '; charset=utf-8' : ''),
        'Content-Length': data.length
      });
      res.end(req.method === 'HEAD' ? undefined : data);
    } catch {
      fail(500, 'Could not serve this asset. Check the project files, then restart the dev server.');
    }
  };
}

export async function start({ ipv4 = false, proxy = '' } = {}) {
  const config = settings({ local: true, ipv4, proxy });
  const servers = [];
  const close = () => {
    for (const server of servers) {
      server.close();
      server.closeAllConnections();
    }
  };
  try {
    for (const [index, site] of SITES.entries()) {
      const url = new URL(config.origins[index]);
      // Never listen on 0.0.0.0 or ::. Cover both common localhost resolutions.
      const hosts = url.hostname === 'localhost'
        ? (ipv4 ? ['127.0.0.1'] : ['127.0.0.1', '::1'])
        : [url.hostname.replace(/[\[\]]/g, '')];
      const handler = await handlerFor(site, config);
      for (const host of hosts) {
        const server = createServer(handler);
        servers.push(server);
        server.listen({ host, port: Number(url.port) });
        await once(server, 'listening');
      }
    }
  } catch (error) {
    close();
    throw error;
  }
  return { origins: config.origins, close };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    if (args.some(arg => arg !== '--ipv4')) throw new Error('Usage: node scripts/dev.mjs [--ipv4]');
    const proxy = process.env.OWED_PROXY_URL;
    const { origins } = await start({ ipv4: args.includes('--ipv4'), proxy });
    console.log(proxy ? 'Using your local Worker.' : 'Scripted model replies. No API key required.');
    for (const [i, site] of SITES.entries()) console.log(site.padEnd(10), origins[i] + '/');
    console.log('Stop all three servers with Ctrl+C.');
  } catch (error) {
    console.error(error.message);
    if (error.code === 'EADDRINUSE') console.error('Stop the process already listening on this port, then retry.');
    if (['EADDRNOTAVAIL', 'EAFNOSUPPORT'].includes(error.code)) console.error('IPv6 unavailable. Try npm run dev -- --ipv4.');
    process.exitCode = 1;
  }
}
