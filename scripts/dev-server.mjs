// Development only: serves public/ (or dist/ with --dist) over https on the Wi-Fi, so changes can
// be tried on phones before they are published. Phones only allow the camera on secure pages, so
// it makes its own certificate for this laptop's addresses (kept in .cert/). It runs no match:
// phones host matches themselves.
import fs from 'node:fs';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import selfsigned from 'selfsigned';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, process.argv.includes('--dist') ? 'dist' : 'public');
const CERT_DIR = path.join(ROOT, '.cert');
const PORT = Number(process.env.PORT) || 8443;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8',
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
  const pems = await selfsigned.generate([{ name: 'commonName', value: 'Blaster Tag dev' }], {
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
  let file = path.normalize(path.join(DIR, decodeURIComponent(url.pathname)));
  if (!file.startsWith(DIR)) {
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
https.createServer(await certificate(ips), serveStatic).listen(PORT, () => {
  console.log(`\n  Blaster Tag (dev) serving ${path.basename(DIR)}/ on:`);
  console.log(`    https://localhost:${PORT}/`);
  for (const ip of ips) console.log(`    https://${ip}:${PORT}/`);
  console.log('\n  Phones warn about the certificate once: "Advanced" → "Proceed"');
  console.log('  (iPhone: "Show Details" → "visit this website").\n');
});
