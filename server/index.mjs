// The game's own server (design: online-lobbies): serves the game's files, the open games
// (/api/lobbies), a health check, and the rooms WebSocket (/rooms), which only passes messages
// between a game's phones. Match rules stay on the host's phone (D3).
//
//   node server/index.mjs          production: plain http on PORT (8080) behind Caddy, serving dist/
//   node server/index.mjs --dev    development: https on the Wi-Fi with a self-signed certificate,
//                                  serving public/, so phones can try changes (PORT 8443)
//
// Environment: PORT, HOST, CLIENT_DIR (the files to serve), ALLOWED_ORIGINS (comma-separated
// browser origins allowed to open /rooms; empty allows all), TRUST_PROXY=1 (behind Caddy: the
// client's address comes from X-Forwarded-For; used for limits only, never stored).
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Rooms } from './rooms.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEV = process.argv.includes('--dev');
const PORT = Number(process.env.PORT) || (DEV ? 8443 : 8080);
const HOST = process.env.HOST || '0.0.0.0';
const DIR = path.resolve(process.env.CLIENT_DIR || path.join(ROOT, DEV ? 'public' : 'dist'));
const ORIGINS = (process.env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
const TRUST_PROXY = process.env.TRUST_PROXY === '1';

const MAX_MESSAGE = 16 * 1024;
const MAX_RATE = 60; // messages a second per connection
const PING_MS = 15_000; // a phone that stops answering is closed, so its game hears `gone` soon

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

const rooms = new Rooms();
setInterval(() => rooms.sweep(), 10_000).unref();

function clientAddress(req) {
  if (TRUST_PROXY) {
    const fwd = String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim();
    if (fwd) return fwd;
  }
  return req.socket.remoteAddress ?? '';
}

function json(res, status, body) {
  res.writeHead(status, { 'content-type': MIME['.json'], 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}

function serveStatic(req, res, pathname) {
  let file = path.normalize(path.join(DIR, decodeURIComponent(pathname)));
  if (file !== DIR && !file.startsWith(DIR + path.sep)) return res.writeHead(403).end();
  if (pathname.endsWith('/')) file = path.join(file, 'index.html');
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) {
      res.writeHead(404, { 'content-type': MIME['.txt'] }).end('Not found');
      return;
    }
    const modified = st.mtime.toUTCString();
    // Everything is revalidated: a release shows at the next start, never a mix of versions.
    const headers = {
      'content-type': MIME[path.extname(file)] ?? 'application/octet-stream',
      'cache-control': 'no-cache',
      'last-modified': modified,
      'x-content-type-options': 'nosniff',
    };
    if (req.headers['if-modified-since'] === modified) return res.writeHead(304, headers).end();
    res.writeHead(200, { ...headers, 'content-length': st.size });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
}

function handle(req, res) {
  const { pathname } = new URL(req.url ?? '/', 'http://x');
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405).end();
  if (pathname === '/health') return json(res, 200, { ok: true });
  if (pathname === '/api/lobbies') return json(res, 200, { lobbies: rooms.list() });
  serveStatic(req, res, pathname);
}

const server = DEV
  ? https.createServer(await (await import('./cert.mjs')).devCertificate(), handle)
  : http.createServer(handle);

const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE });

server.on('upgrade', (req, socket, head) => {
  const { pathname } = new URL(req.url ?? '/', 'http://x');
  const origin = req.headers.origin;
  if (pathname !== '/rooms' || (origin && ORIGINS.length && !ORIGINS.includes(origin))) {
    socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => connected(ws, clientAddress(req)));
});

function connected(ws, addr) {
  const conn = {
    send: (m) => ws.readyState === ws.OPEN && ws.send(JSON.stringify(m)),
  };
  let alive = true;
  let count = 0;
  let second = Date.now();
  ws.on('pong', () => (alive = true));
  const ping = setInterval(() => {
    if (!alive) return ws.terminate();
    alive = false;
    ws.ping();
  }, PING_MS);
  ws.on('message', (data) => {
    const now = Date.now();
    if (now - second >= 1000) {
      second = now;
      count = 0;
    }
    if (++count > MAX_RATE) return ws.close(1008, 'too many messages');
    let m;
    try {
      m = JSON.parse(String(data));
    } catch {
      return;
    }
    switch (m?.t) {
      case 'open':
        return rooms.open(conn, m);
      case 'enter':
        return rooms.enter(conn, m, addr);
      case 'to':
        return rooms.relay(conn, m);
      case 'status':
        return rooms.status(conn, m);
      case 'leave':
        return rooms.leave(conn);
    }
  });
  ws.on('close', () => {
    clearInterval(ping);
    rooms.leave(conn);
  });
  // A player who reconnected elsewhere: this old socket is told `replaced`, then closed.
  const send = conn.send;
  conn.send = (m) => {
    send(m);
    if (m.t === 'replaced') ws.close(1000, 'replaced');
  };
}

server.listen(PORT, HOST, async () => {
  if (!DEV) return console.log(`Blaster Tag server on http://${HOST}:${PORT}/ serving ${DIR}`);
  const { lanAddresses } = await import('./cert.mjs');
  console.log(`\n  Blaster Tag (dev) serving ${path.basename(DIR)}/ and its rooms on:`);
  console.log(`    https://localhost:${PORT}/`);
  for (const ip of lanAddresses()) console.log(`    https://${ip}:${PORT}/`);
  console.log('\n  Phones warn about the certificate once: "Advanced" → "Proceed"');
  console.log('  (iPhone: "Show Details" → "visit this website").\n');
});

for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => process.exit(0));
