// Checks a running server (docs/hosting.md): the game, its files, the open games, the health check,
// a 404, and a room over the WebSocket (host, then join with the code).
//   node deploy/smoke-test.mjs https://blaster-tag.138-2-144-201.sslip.io
//   node deploy/smoke-test.mjs http://localhost:8080
const base = (process.argv[2] || 'http://localhost:8080').replace(/\/$/, '');
let failed = 0;
const check = (ok, what) => {
  console.log(`${ok ? '✓' : '✗'} ${what}`);
  if (!ok) failed++;
};

const page = await fetch(`${base}/`);
check(page.ok && (await page.text()).includes('BLASTER'), 'the game page');
check((await fetch(`${base}/?join=1234`)).ok, 'a shared link');
for (const f of ['js/app.js', 'js/net/relay.js', 'sw.js', 'manifest.webmanifest', 'img/blaster.png']) {
  check((await fetch(`${base}/${f}`)).ok, f);
}
const sw = await (await fetch(`${base}/sw.js`)).text();
check(!sw.includes("const VERSION = 'dev';"), 'the service worker carries the release version');
check((await fetch(`${base}/js/nothing.js`)).status === 404, 'a missing file is 404');
const health = await fetch(`${base}/health`);
check(health.ok && (await health.json()).ok === true, '/health');
const lobbies = await fetch(`${base}/api/lobbies`);
check(lobbies.ok && Array.isArray((await lobbies.json()).lobbies), '/api/lobbies');

// A room: one connection hosts, another joins with the code and hears from the first.
const ws = base.replace(/^http/, 'ws') + '/rooms';
const origin = base;
const open = (id) =>
  new Promise((resolve, reject) => {
    const s = new WebSocket(ws, { headers: { origin } });
    const got = [];
    s.onmessage = (e) => got.push(JSON.parse(e.data));
    s.onopen = () => resolve({ s, got, send: (m) => s.send(JSON.stringify({ ...m, id })) });
    s.onerror = () => reject(new Error('WebSocket refused'));
  });
const until = async (fn) => {
  for (const t = Date.now(); !fn(); ) {
    if (Date.now() - t > 5000) throw new Error('timed out');
    await new Promise((r) => setTimeout(r, 50));
  }
};
try {
  const host = await open('smoke-host');
  host.send({ t: 'open', name: 'Smoke test' });
  await until(() => host.got.some((m) => m.t === 'opened'));
  const code = host.got.find((m) => m.t === 'opened').code;
  const guest = await open('smoke-guest');
  guest.send({ t: 'enter', code });
  await until(() => guest.got.some((m) => m.t === 'entered'));
  guest.s.send(JSON.stringify({ t: 'to', to: 'smoke-host', msg: { t: 'ping' } }));
  await until(() => host.got.some((m) => m.t === 'from' && m.msg?.t === 'ping'));
  check(true, `a room: hosted (${code}), joined with its code, a message relayed`);
  host.s.close();
  guest.s.close();
} catch (e) {
  check(false, `a room: ${e.message}`);
}
process.exit(failed ? 1 : 0);
