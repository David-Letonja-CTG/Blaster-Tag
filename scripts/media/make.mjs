// Gameplay videos: renders a living room in Blender as camera footage, plays Blaster Tag on
// headless phones that see it (a match and target practice), records their screens, and writes
// MP4s to media-out/ and short animated WebP clips to docs/media/ for the README.
// Run: BLENDER=path/to/blender node scripts/media/make.mjs
// See docs/architecture.md, "Gameplay videos".
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const here = path.join(root, 'scripts/media');
const BLENDER = process.env.BLENDER || 'blender';
const work = path.join(root, 'media-out');
const foot = path.join(work, 'footage');
const out = path.join(work, 'rec');
const PORT = 4346;
const URL = `https://localhost:${PORT}/?debug`;
const track = (clip) => JSON.parse(fs.readFileSync(path.join(foot, `${clip}-track.json`), 'utf8'));
fs.mkdirSync(foot, { recursive: true });
fs.mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function phone(name, preset, clip) {
  const browser = await chromium.launch({
    args: [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      `--use-file-for-fake-video-capture=${path.join(foot, `${clip}.y4m`)}`,
      '--autoplay-policy=no-user-gesture-required',
    ],
  });
  const ctx = await browser.newContext({
    ignoreHTTPSErrors: true,
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    permissions: ['camera'],
    hasTouch: false,
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log(`[${name}] ${e.message}`));
  await page.goto(URL);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.fill('#name', name);
  await page.click(`.swatch:has-text("${preset}")`);
  return { name, browser, page, id: await page.evaluate(() => window.__bt.myId) };
}

/** Records the page with CDP screencast; stop() writes frames resampled to 30 fps. */
async function record(p, name) {
  const cdp = await p.page.context().newCDPSession(p.page);
  const frames = [];
  const events = [];
  cdp.on('Page.screencastFrame', (f) => {
    frames.push({ t: f.metadata.timestamp, data: f.data });
    cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: 780, maxHeight: 1688 });
  const t0 = Date.now() / 1000;
  return {
    mark: (label) => events.push({ label, t: Date.now() / 1000 - t0 }),
    async stop() {
      await cdp.send('Page.stopScreencast');
      const dir = path.join(out, name);
      fs.rmSync(dir, { recursive: true, force: true });
      fs.mkdirSync(dir);
      const start = frames[0].t;
      const end = frames.at(-1).t;
      let i = 0;
      let n = 0;
      for (let t = start; t <= end; t += 1 / 30) {
        while (i + 1 < frames.length && frames[i + 1].t <= t) i++;
        fs.writeFileSync(path.join(dir, `${String(++n).padStart(5, '0')}.jpg`), Buffer.from(frames[i].data, 'base64'));
      }
      const offset = start - t0;
      fs.writeFileSync(
        path.join(out, `${name}-events.json`),
        JSON.stringify(events.map((e) => ({ ...e, frame: Math.round((e.t - offset) * 30) + 1 })), null, 1),
      );
      console.log(`${name}: ${frames.length} captured, ${n} frames, ${(end - start).toFixed(1)} s`);
    },
  };
}

/** Each animation frame, points the view (and compass) the way the rendered camera faces. */
function followCamera(p, clip, extra = '') {
  const { view, fps } = track(clip);
  return p.page.evaluate(
    ([view, fps, extra]) => {
      const loop = () => {
        const v = document.getElementById('playVideo');
        if (v && v.srcObject && v.currentTime > 0) {
          const [yaw, pitch] = view[Math.floor(v.currentTime * fps) % view.length];
          window.__view = { yaw, pitch };
          window.__bt.setView({ yaw, pitch });
          if (extra) new Function('yaw', 'pitch', extra)(yaw, pitch);
        }
        requestAnimationFrame(loop);
      };
      loop();
    },
    [view, fps, extra],
  );
}

const tap = (p) => p.page.mouse.click(195, 420);
const locked = (p) => p.page.evaluate(() => document.getElementById('crosshair').classList.contains('locked'));

async function add(host, joiner) {
  await host.page.click('#addBtn');
  await host.page.waitForFunction(() => window.__bt.code());
  const offer = await host.page.evaluate(() => window.__bt.code());
  await joiner.page.click('#joinBtn');
  await joiner.page.waitForSelector('#qrscan:not([hidden])');
  await joiner.page.evaluate((c) => window.__bt.scanAsJoiner(c), offer);
  await joiner.page.waitForFunction(() => window.__bt.code());
  const reply = await joiner.page.evaluate(() => window.__bt.code());
  await host.page.click('#showPrimary');
  await host.page.waitForSelector('#qrscan:not([hidden])');
  await host.page.evaluate((c) => window.__bt.scanAsHost(c), reply);
  await joiner.page.waitForSelector('#lobby:not([hidden])', { timeout: 20000 });
  await host.page.click('#showBack').catch(() => {});
}

async function match() {
  // Ana (blue shirt) sees the footage of Bor in a red shirt; Bor's camera sweeps the room.
  const ana = await phone('Ana', 'Blue', 'match');
  const bor = await phone('Bor', 'Red', 'practice');
  try {
    await ana.page.click('#hostBtn');
    await ana.page.waitForSelector('#lobby:not([hidden])');
    await add(ana, bor);
    await ana.page.waitForSelector('#lobby:not([hidden])');
    await ana.page.click('#killChoices .btn:has-text("3")');
    // Ana faces north; Bor faces her (south), turning as his camera turns: the arc follows.
    await ana.page.evaluate(() => window.__bt.setHeading(0));
    await followCamera(bor, 'practice', 'window.__bt.setHeading((180 + yaw + 360) % 360)');
    await ana.page.waitForTimeout(600);
    const ra = await record(ana, 'match-ana');
    const rb = await record(bor, 'match-bor');
    await ana.page.waitForTimeout(1200);
    await ana.page.click('#startBtn');
    let last = 0;
    let wild = Date.now() + 2500;
    const t0 = Date.now();
    while (Date.now() - t0 < 60000) {
      const phase = await ana.page.evaluate(() => window.__bt.state?.phase);
      if (phase !== 'playing' && Date.now() - t0 > 3000) break;
      const now = Date.now();
      if (now - last > 300 && (await locked(ana))) {
        await tap(ana);
        ra.mark('shot');
        rb.mark('shot');
        last = now;
      } else if (now > wild && now - last > 300) {
        await tap(ana); // a hurried shot that misses
        last = now;
        wild = now + 3000 + Math.random() * 3000;
      }
      await sleep(40);
    }
    ra.mark('over');
    rb.mark('over');
    await ana.page.waitForTimeout(3500);
    await ra.stop();
    await rb.stop();
  } finally {
    await ana.browser.close();
    await bor.browser.close();
  }
}

async function practice() {
  const p = await phone('Ana', 'Blue', 'practice');
  try {
    // The camera rests on three spots; each drone is put on a free spot as it appears.
    await followCamera(
      p,
      'practice',
      `const d = window.__bt.drill; if (!d) return;
       d.wide = true;
       const spots = [{yaw: 332, pitch: 5}, {yaw: 4, pitch: 2}, {yaw: 30, pitch: 7}];
       window.__spot ??= new Map();
       const taken = new Set([...window.__spot].filter(([id]) => d.drones.some((x) => x.id === id)).map(([, s]) => s));
       for (const x of d.drones) if (!window.__spot.has(x.id)) {
         const s = spots.findIndex((_, i) => !taken.has(i));
         if (s >= 0) { Object.assign(x, spots[s]); window.__spot.set(x.id, s); taken.add(s); }
       }`,
    );
    await p.page.waitForTimeout(800);
    const r = await record(p, 'practice');
    await p.page.waitForTimeout(1500);
    await p.page.click('#practiceBtn');
    let last = 0;
    let wild = Date.now() + 4000;
    const t0 = Date.now();
    while (Date.now() - t0 < 34000) {
      const now = Date.now();
      if (now - last > 280 && (await locked(p))) {
        await tap(p);
        r.mark('shot');
        last = now;
      } else if (now > wild && now - last > 300) {
        await tap(p);
        last = now;
        wild = now + 4000 + Math.random() * 3000;
      }
      await sleep(40);
    }
    await p.page.evaluate(() => window.__bt.finishPractice());
    r.mark('results');
    await p.page.waitForTimeout(3500);
    await r.stop();
  } finally {
    await p.browser.close();
  }
}

function blender(script, ...args) {
  const r = spawnSync(BLENDER, ['-b', '-P', path.join(here, script), '--', ...args], {
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  if (r.status !== 0) throw new Error(`blender ${script} failed (${r.error?.message ?? r.status})`);
}

/** Short looping clip for the README: frames from..from+n of a recording, as an animated WebP. */
async function webpClip(name, from, seconds, file) {
  const dir = path.join(out, name);
  const all = fs.readdirSync(dir).filter((f) => f.endsWith('.jpg')).sort();
  const FPS = 12;
  const pick = [];
  for (let t = 0; t < seconds; t += 1 / FPS) pick.push(all[Math.min(all.length - 1, from + Math.round(t * 30))]);
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const W = 260;
  const H = 562;
  const frames = [];
  for (const f of pick) {
    const jpg = fs.readFileSync(path.join(dir, f)).toString('base64');
    const webp = await page.evaluate(
      async ([jpg, W, H]) => {
        const img = new Image();
        img.src = `data:image/jpeg;base64,${jpg}`;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = W;
        c.height = H;
        c.getContext('2d', { alpha: false }).drawImage(img, 0, 0, W, H);
        return c.toDataURL('image/webp', 0.7).split(',')[1];
      },
      [jpg, W, H],
    );
    frames.push(Buffer.from(webp, 'base64'));
  }
  await browser.close();
  fs.writeFileSync(file, animatedWebp(frames, W, H, Math.round(1000 / FPS)));
  console.log(`${path.relative(root, file)}: ${pick.length} frames, ${(fs.statSync(file).size / 1e6).toFixed(1)} MB`);
}

/** Muxes single-frame lossy WebPs (all W×H, opaque) into one looping animated WebP. */
function animatedWebp(frames, W, H, ms) {
  const u24 = (n) => Buffer.from([n & 255, (n >> 8) & 255, (n >> 16) & 255]);
  const chunk = (id, data) => {
    const head = Buffer.alloc(8);
    head.write(id, 0, 'ascii');
    head.writeUInt32LE(data.length, 4);
    return Buffer.concat([head, data, Buffer.alloc(data.length % 2)]);
  };
  const vp8x = Buffer.concat([Buffer.from([0x02, 0, 0, 0]), u24(W - 1), u24(H - 1)]);
  const anim = Buffer.from([0, 0, 0, 0, 0, 0]); // background, loop forever
  const anmf = frames.map((webp) => {
    // Only the frame's image chunks (ALPH, VP8, VP8L): no RIFF header, VP8X or colour profile.
    const parts = [];
    for (let o = 12; o + 8 <= webp.length; ) {
      const n = webp.readUInt32LE(o + 4);
      const end = o + 8 + n + (n % 2);
      if (['ALPH', 'VP8 ', 'VP8L'].includes(webp.toString('latin1', o, o + 4))) parts.push(webp.subarray(o, end));
      o = end;
    }
    const image = Buffer.concat(parts);
    return chunk('ANMF', Buffer.concat([u24(0), u24(0), u24(W - 1), u24(H - 1), u24(ms), Buffer.from([0]), image]));
  });
  const body = Buffer.concat([Buffer.from('WEBP'), chunk('VP8X', vp8x), chunk('ANIM', anim), ...anmf]);
  const riff = Buffer.alloc(8);
  riff.write('RIFF', 0, 'ascii');
  riff.writeUInt32LE(body.length, 4);
  return Buffer.concat([riff, body]);
}

const firstShot = (name) =>
  JSON.parse(fs.readFileSync(path.join(out, `${name}-events.json`), 'utf8')).find((e) => e.label === 'shot').frame;

for (const clip of ['match', 'practice']) {
  if (fs.existsSync(path.join(foot, `${clip}.y4m`))) continue;
  console.log(`rendering the ${clip} footage (a few minutes)`);
  blender('room.py', foot, clip);
}
const server = spawn(process.execPath, ['scripts/dev-server.mjs'], {
  cwd: root,
  env: { ...process.env, PORT: String(PORT) },
  stdio: 'ignore',
});
try {
  await sleep(1500);
  await match();
  await practice();
} finally {
  server.kill();
}
for (const name of ['match-ana', 'match-bor', 'practice']) {
  blender('tomp4.py', path.join(out, name), path.join(work, `${name}.mp4`));
  console.log(`media-out/${name}.mp4`);
}
await webpClip('match-ana', Math.max(1, firstShot('match-ana') - 20), 10, path.join(root, 'docs/media/match.webp'));
await webpClip('practice', Math.max(1, firstShot('practice') - 20), 10, path.join(root, 'docs/media/practice.webp'));
