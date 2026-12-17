// Local-network game server: serves the web app over HTTPS (phones only allow the camera on
// secure pages) and runs one match over a WebSocket at /ws. Run it on a laptop on the same Wi-Fi.
import fs from 'node:fs';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import selfsigned from 'selfsigned';
import { WebSocketServer } from 'ws';
import qrcode from 'qrcode-terminal';
import { Game } from './game.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');
const CERT_DIR = path.join(ROOT, '.cert');
const PORT = Number(process.env.PORT) || 8443;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
};

function lanAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal) out.push(a.address);
  }
  // Home Wi-Fi ranges first; virtual adapters (WSL, Docker) usually live in 172.x.
  const rank = (ip) => (ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : 2);
  return out.sort((a, b) => rank(a) - rank(b));
}

// The certificate is kept in .cert/ so phones only accept the warning once, and is
// regenerated when the laptop's addresses change.
async function certificate(ips) {
  const meta = path.join(CERT_DIR, 'ips.json');
  const keyFile = path.join(CERT_DIR, 'key.pem');
  const certFile = path.join(CERT_DIR, 'cert.pem');
  try {
    const saved = JSON.parse(fs.readFileSync(meta, 'utf8'));
    if (ips.every((ip) => saved.includes(ip))) {
      return { key: fs.readFileSync(keyFile), cert: fs.readFileSync(certFile) };
    }
  } catch {
    // no certificate yet
  }
  const notAfter = new Date();
  notAfter.setFullYear(notAfter.getFullYear() + 2);
  const pems = await selfsigned.generate([{ name: 'commonName', value: 'Blaster Tag' }], {
    keySize: 2048,
    algorithm: 'sha256',
    notAfterDate: notAfter,
    extensions: [
      {
        name: 'subjectAltName',
        altNames: [
          { type: 2, value: 'localhost' },
          { type: 7, ip: '127.0.0.1' },
          ...ips.map((ip) => ({ type: 7, ip })),
        ],
      },
    ],
  });
  fs.mkdirSync(CERT_DIR, { recursive: true });
  fs.writeFileSync(keyFile, pems.private);
  fs.writeFileSync(certFile, pems.cert);
  fs.writeFileSync(meta, JSON.stringify(ips));
  return { key: pems.private, cert: pems.cert };
}

function serveStatic(req, res) {
  const url = new URL(req.url ?? '/', 'https://x');
  let file = path.normalize(path.join(PUBLIC, decodeURIComponent(url.pathname)));
  if (!file.startsWith(PUBLIC)) {
    res.writeHead(403).end();
    return;
  }
  if (url.pathname.endsWith('/')) file = path.join(file, 'index.html');
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
      return;
    }
    res.writeHead(200, {
      'content-type': MIME[path.extname(file)] ?? 'application/octet-stream',
      'cache-control': 'no-cache',
    });
    res.end(data);
  });
}

const ips = lanAddresses();
const server = https.createServer(await certificate(ips), serveStatic);
const wss = new WebSocketServer({ server, path: '/ws' });
const game = new Game();
/** @type {Map<import('ws').WebSocket, string>} */
const sockets = new Map();

function broadcast(msg) {
  const data = JSON.stringify(msg);
  for (const ws of sockets.keys()) if (ws.readyState === ws.OPEN) ws.send(data);
}
const sendState = () => broadcast(game.snapshot(Date.now()));

wss.on('connection', (ws) => {
  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(String(raw));
    } catch {
      return;
    }
    const now = Date.now();
    if (msg.t === 'join') {
      const id = typeof msg.id === 'string' && /^[\w-]{8,40}$/.test(msg.id) ? msg.id : crypto.randomUUID();
      // A second tab with the same id takes the player over.
      for (const [other, oid] of sockets) if (oid === id && other !== ws) sockets.delete(other);
      if (!game.join(id, msg.name, msg.color, now)) {
        ws.send(JSON.stringify({ t: 'full' }));
        return;
      }
      sockets.set(ws, id);
      ws.send(JSON.stringify({ t: 'welcome', id }));
      sendState();
      return;
    }
    const id = sockets.get(ws);
    if (!id) return;
    switch (msg.t) {
      case 'color':
        if (game.setColor(id, msg.color)) sendState();
        break;
      case 'start':
        if (game.start(Number(msg.killsToWin), now)) sendState();
        break;
      case 'lobby':
        if (game.toLobby()) sendState();
        break;
      case 'hit': {
        const ev = game.hit(id, String(msg.target), now);
        if (ev) {
          broadcast({ t: 'hit', ...ev });
          sendState();
        }
        break;
      }
      case 'shot':
        // Others hear a blaster go off somewhere; no game effect.
        broadcast({ t: 'shot', by: id });
        break;
    }
  });
  ws.on('close', () => {
    const id = sockets.get(ws);
    sockets.delete(ws);
    if (id && ![...sockets.values()].includes(id) && game.disconnect(id, Date.now())) sendState();
  });
});

setInterval(() => {
  if (game.tick(Date.now())) sendState();
}, 200);

server.listen(PORT, () => {
  const urls = ips.map((ip) => `https://${ip}:${PORT}/`);
  console.log('\n  BLASTER TAG is running.\n');
  if (urls.length) {
    console.log('  On each phone (same Wi-Fi), open:');
    for (const u of urls) console.log(`    ${u}`);
    console.log('\n  The browser warns about the certificate once: choose "Advanced" → "Proceed"');
    console.log('  (iPhone: "Show Details" → "visit this website").\n');
    qrcode.generate(urls[0], { small: true }, (q) => console.log(q));
  } else {
    console.log(`  No Wi-Fi address found. On this computer: https://localhost:${PORT}/`);
  }
});
