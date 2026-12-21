// End-to-end match on four "phones" (headless Chromium with fake cameras) through the game's own
// server, started here in development mode (spec: phone-hosting, match):
// - Ana hosts, Bor finds her game in the open games list and joins with its code, Cid joins with a
//   shared link, and Ana shoots Bor. Dan joins the running match from the list.
// - Ana's phone dies and the match goes on under Bor; Dan leaves and the last two play on.
// - Cid leaves too: Bor, alone, sees the countdown, and the match stops back to the lobby.
//
//   npm run e2e            (SHOTS=dir to keep screenshots)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 4343;
const URL = `https://localhost:${PORT}/?debug`;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'blaster-e2e-'));
const shots = process.env.SHOTS;

/**
 * A camera that sees one flat colour (YUV4MPEG2, two frames, looped by Chromium). With `spot`, it
 * sees that colour only as a square of `spot.size` pixels in the middle, like a shirt far away,
 * on a background of the first colour.
 */
function camera(name, [r, g, b], spot) {
  const W = 320;
  const H = 240;
  const yuv = ([r, g, b]) => [
    Math.round(0.299 * r + 0.587 * g + 0.114 * b),
    Math.round(128 - 0.1687 * r - 0.3313 * g + 0.5 * b),
    Math.round(128 + 0.5 * r - 0.4187 * g - 0.0813 * b),
  ];
  const [Y, U, V] = yuv([r, g, b]);
  const planes = [Buffer.alloc(W * H, Y), Buffer.alloc((W * H) / 4, U), Buffer.alloc((W * H) / 4, V)];
  if (spot) {
    const [sy, su, sv] = yuv(spot.rgb);
    const x0 = W / 2 - spot.size / 2;
    const y0 = H / 2 - spot.size / 2;
    for (let y = y0; y < y0 + spot.size; y++) planes[0].fill(sy, y * W + x0, y * W + x0 + spot.size);
    for (let y = y0 / 2; y < (y0 + spot.size) / 2; y++) {
      planes[1].fill(su, y * (W / 2) + x0 / 2, y * (W / 2) + (x0 + spot.size) / 2);
      planes[2].fill(sv, y * (W / 2) + x0 / 2, y * (W / 2) + (x0 + spot.size) / 2);
    }
  }
  const frame = Buffer.concat([Buffer.from('FRAME\n'), ...planes]);
  const file = path.join(tmp, `${name}.y4m`);
  fs.writeFileSync(
    file,
    Buffer.concat([Buffer.from(`YUV4MPEG2 W${W} H${H} F30:1 Ip A1:1 C420jpeg\n`), frame, frame]),
  );
  return file;
}

const step = (msg) => console.log(`• ${msg}`);
function check(ok, msg) {
  if (!ok) throw new Error(`FAILED: ${msg}`);
  console.log(`  ✓ ${msg}`);
}

async function phone(name, preset, sees, url = URL, spot) {
  const browser = await chromium.launch({
    args: [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      `--use-file-for-fake-video-capture=${camera(name, sees, spot)}`,
    ],
  });
  const ctx = await browser.newContext({
    ignoreHTTPSErrors: true,
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    permissions: ['camera'],
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log(`  [${name}] page error: ${e.message}`));
  await page.goto(url);
  await page.fill('#name', name);
  await page.click(`.swatch:has-text("${preset}")`);
  const id = await page.evaluate(() => window.__bt.myId);
  if (shots && name === 'Ana') await page.screenshot({ path: path.join(shots, 'join.png') });
  return { name, browser, page, id };
}

const shot = (p, file) => shots && p.page.screenshot({ path: path.join(shots, file) });
const bt = (p, fn, arg) => p.page.evaluate(fn, arg);
const hostOf = (p) => bt(p, () => window.__bt.state?.host);
const hpOf = (p, id) => bt(p, (id) => window.__bt.state?.players.find((x) => x.id === id)?.hp, id);

/** The joiner taps the host's game in the open games list and types its code. */
async function joinByList(host, joiner, code) {
  await joiner.page.locator('#games li', { hasText: `${host.name}'s game` }).click();
  await joiner.page.fill('#codeInput', code);
  await joiner.page.click('#joinBtn');
  await joiner.page.waitForSelector('#lobby:not([hidden])', { timeout: 10000 });
}

/** The element is in the bottom fifth of the screen, where a thumb reaches it. */
async function atBottom(p, sel) {
  const box = await p.page.locator(sel).boundingBox();
  const h = p.page.viewportSize().height;
  return box !== null && box.y > h * 0.8 && box.y + box.height <= h;
}

async function fire(p, times) {
  for (let i = 0; i < times; i++) {
    await p.page.mouse.click(195, 420);
    await p.page.waitForTimeout(320);
  }
}

const server = spawn(process.execPath, ['server/index.mjs', '--dev'], {
  cwd: ROOT,
  env: { ...process.env, PORT: String(PORT) },
  stdio: 'ignore',
});
const phones = [];
try {
  await new Promise((r) => setTimeout(r, 1500));
  step('three phones open the game');
  const ana = await phone('Ana', 'Red', [30, 70, 160]); // sees Bor's blue shirt
  const bor = await phone('Bor', 'Blue', [128, 128, 128]); // sees a grey wall
  const cid = await phone('Cid', 'Green', [30, 70, 160]); // sees Bor's blue shirt
  phones.push(ana, bor, cid);

  step('the camera screens\' buttons can be tapped');
  await ana.page.click('#scanBtn');
  await ana.page.waitForSelector('#scanUse:not([disabled])');
  await shot(ana, 'scan.png');
  check(await atBottom(ana, '#scanUse'), 'Use this colour sits at the bottom');
  await ana.page.click('#scanUse', { timeout: 3000 });
  check(
    (await ana.page.textContent('#chosenText')) === 'Scanned shirt colour',
    'Use this colour takes the scanned shirt',
  );
  await ana.page.click('.swatch:has-text("Red")');

  step('Bor practises alone (no motion sensors: the drones float on screen)');
  await bor.page.click('#practiceBtn');
  await bor.page.waitForSelector('#play:not([hidden]) .drone', { state: 'attached' });
  check((await bor.page.$$('.drone')).length === 3, 'three drones');
  const droneId = await bt(bor, () => window.__bt.drill.drones[0].id);
  const aimAtDrone = () =>
    bt(
      bor,
      (id) => {
        const at = window.__bt.drill.dronesAt(performance.now()).find((p) => p.drone.id === id);
        window.__bt.setView({ yaw: at.yaw, pitch: at.pitch });
      },
      droneId,
    );
  for (let i = 1; i <= 4; i++) {
    await aimAtDrone();
    await bor.page.waitForSelector('#crosshair.locked');
    if (i === 3) await shot(bor, 'practice.png');
    await bor.page.mouse.click(195, 420);
    await bor.page.waitForTimeout(320);
  }
  check((await bt(bor, () => window.__bt.drill.score)) === 1, 'four hits destroy a drone');
  await bor.page.click('#zoomBtn');
  await bor.page.waitForTimeout(100);
  const zoomed = await bor.page.evaluate(() =>
    [...document.querySelectorAll('.drone')].some((d) => / scale\(2\)/.test(d.style.transform)),
  );
  check(zoomed, 'zoomed to 2×, the drones are drawn twice as big');
  await bor.page.click('#zoomBtn');
  await bor.page.click('#zoomBtn');
  await bt(bor, () => window.__bt.droneFires());
  await bor.page.waitForFunction(() => Number(document.getElementById('hpNum').textContent) <= 75);
  check(await bor.page.isVisible('#hpNum'), 'a drone hits back: health drops');
  check(
    await bor.page.$eval('#arc', (e) => e.classList.contains('go')),
    'the arc points toward the drone that fired',
  );
  await shot(bor, 'practice-hit.png');
  await bt(bor, () => window.__bt.setView({ yaw: 120, pitch: 0 })); // facing away from them all
  await bor.page.waitForSelector('#droneArrow:not([hidden])');
  const arrow = await bor.page.locator('#droneArrow').boundingBox();
  check(arrow.x + arrow.width / 2 < 195, 'the edge arrow points back to the left, toward the drones');
  await shot(bor, 'practice-arrow.png');
  await bt(bor, () => window.__bt.finishPractice());
  await bor.page.waitForSelector('#drill:not([hidden])');
  check((await bor.page.textContent('#drillScore')) === '1', 'the results show 1 drone');
  check((await bt(bor, () => window.__bt.zoom)) === 1, 'the zoom is back to 1× after the round');
  check((await bor.page.textContent('#drillAcc')) === '100%', 'and 100% accuracy');
  check(await bor.page.isVisible('#drillNew'), 'a new best');
  await shot(bor, 'practice-results.png');
  await bt(bor, () => window.__bt.setView(null));
  await bor.page.click('#drillBack');
  check(await bor.page.isVisible('#join'), 'Back returns to the start screen');

  step('Online play');
  await bor.page.click('#onlineBtn');
  await bor.page.waitForSelector('#online:not([hidden])');
  await bor.page.waitForFunction(() => /No games yet/.test(document.getElementById('gamesNote').textContent));
  check(true, 'with nobody hosting, the open games list says so');
  await bor.page.click('#onlineBack');
  check(await bor.page.isVisible('#join'), 'Back returns to the start screen');
  await bor.page.click('#onlineBtn');

  step('Ana hosts; Bor finds her game and joins with its code');
  await ana.page.click('#onlineBtn');
  await ana.page.click('#hostBtn');
  await ana.page.waitForSelector('#lobby:not([hidden])');
  await ana.page.waitForFunction(() => /^\d{4}$/.test(document.getElementById('lobbyCode').textContent));
  const code = await ana.page.textContent('#lobbyCode');
  check(true, `Ana's lobby shows the game's code (${code})`);
  await shot(ana, 'lobby-host.png');
  await bor.page.waitForSelector("#games li:has-text(\"Ana's game\")", { timeout: 10000 });
  check(/1 player/.test(await bor.page.textContent('#games li')), "Bor's open games list Ana's game, 1 player");
  check(!(await bor.page.textContent('#games')).includes(code), 'without its code');
  await bor.page.locator('#games li', { hasText: "Ana's game" }).click();
  check(/Ana's game/.test(await bor.page.textContent('#codeLabel')), 'tapping it asks for the code');
  await shot(bor, 'open-games.png');
  await bor.page.fill('#codeInput', code === '1234' ? '4321' : '1234');
  await bor.page.click('#joinBtn');
  await bor.page.waitForSelector('#joinErr:not([hidden])');
  check(/No game has that code/.test(await bor.page.textContent('#joinErr')), 'a wrong code is refused');
  await joinByList(ana, bor, code);
  check(true, 'the right code puts Bor in the lobby');

  step('Cid opens a shared link');
  await cid.page.goto(`https://localhost:${PORT}/?debug&join=${code}`);
  check(/Invited to game/.test(await cid.page.textContent('#inviteNote')), 'a new player is told what to do');
  await cid.page.fill('#name', 'Cid');
  await cid.page.click('.swatch:has-text("Green")');
  await cid.page.click('#onlineBtn');
  check((await cid.page.inputValue('#codeInput')) === code, 'the link fills in the code');
  await cid.page.click('#joinBtn');
  await cid.page.waitForSelector('#lobby:not([hidden])', { timeout: 10000 });
  await ana.page.waitForFunction(() => window.__bt.state.players.length === 3);
  check(true, 'the host lists 3 players');
  await bor.page.waitForFunction(() => window.__bt.state?.players.length === 3);
  check((await cid.page.textContent('#lobbyCode')) === code, 'every lobby shows the same code');
  await bor.page.click('#changeShirt');
  const red = bor.page.locator('.swatch', { hasText: 'Red' });
  check((await red.isDisabled()) && /Ana/.test(await red.textContent()), "changing shirt, Ana's red is greyed out with her name");
  await bor.page.click('#saveBtn');
  await bor.page.waitForSelector('#lobby:not([hidden])');
  await shot(bor, 'lobby.png');

  step('a match to 5; Ana, facing east, hits Bor, who faces north');
  await bt(ana, () => window.__bt.setHeading(90));
  await bt(bor, () => window.__bt.setHeading(0));
  await bor.page.click('#killChoices .btn:has-text("5")');
  await bor.page.click('#startBtn'); // a player who is not hosting can start
  await ana.page.waitForSelector('#play:not([hidden])');
  await ana.page.waitForTimeout(2300); // spawn protection
  await ana.page.waitForSelector('#crosshair.locked');
  check(await ana.page.isVisible('#tag.on'), 'the target tag shows on lock');
  check(await ana.page.isVisible('#blaster'), 'the blaster is on screen');
  await ana.page.mouse.click(195, 420);
  await ana.page.waitForTimeout(60);
  await shot(ana, 'firing.png');
  const beam = await ana.page.evaluate(() => {
    const b = document.getElementById('beam').getBoundingClientRect();
    const g = document.getElementById('blaster').getBoundingClientRect();
    return { beamBottom: b.bottom, blasterTop: g.top, blasterBottom: g.bottom };
  });
  check(
    beam.beamBottom > beam.blasterTop && beam.beamBottom < beam.blasterBottom,
    'the beam starts at the blaster',
  );
  await ana.page.waitForTimeout(320);
  await fire(ana, 1);
  await bor.page.waitForFunction((id) => window.__bt.state.players.find((p) => p.id === id).hp === 50, bor.id);
  check((await hpOf(cid, bor.id)) === 50, 'Bor is at 50 on every phone');
  check((await bor.page.textContent('#hpNum')) === '50', "Bor's health number shows 50");
  check((await bor.page.textContent('#goal')) === 'First to 5', 'the goal shows at the top');
  check(
    (await ana.page.$eval('#tagHp', (e) => e.style.width)) === '50%',
    "Ana's target tag shows Bor at half health",
  );
  check(
    (await bor.page.$eval('#arc', (e) => e.dataset.angle)) === '-90',
    "Bor's damage arc points left, toward Ana",
  );
  await bor.page.waitForTimeout(100);
  await shot(bor, 'hit-from-left.png');

  step("Dan, in Bor's blue, can't join; in yellow he joins the running match from the list");
  // Dan sees Bor's blue shirt far away: a small patch in the middle of a grey wall.
  const dan = await phone('Dan', 'Blue', [128, 128, 128], URL, { rgb: [30, 70, 160], size: 8 });
  phones.push(dan);
  await dan.page.click('#onlineBtn');
  const anasGame = "#games li:has-text(\"Ana's game\")";
  await dan.page.waitForSelector(anasGame, { timeout: 10000 });
  check(/your colour is taken/.test(await dan.page.textContent(anasGame)), 'the list says his colour is taken there');
  await dan.page.click(anasGame);
  check(/already wears your shirt colour/.test(await dan.page.textContent('#joinErr')), 'tapping it says why');
  await dan.page.fill('#codeInput', code);
  await dan.page.click('#joinBtn');
  await dan.page.waitForFunction(() => /Each colour plays once/.test(document.getElementById('joinErr').textContent));
  check(true, 'joining with the code is refused too');
  await shot(dan, 'colour-taken.png');
  await dan.page.click('#onlineBack');
  await dan.page.click('.swatch:has-text("Yellow")');
  await dan.page.click('#onlineBtn');
  await dan.page.waitForFunction(() => !/taken/.test(document.getElementById('games').textContent));
  const entry = await dan.page.textContent(anasGame);
  check(/MATCH ON/.test(entry) && /3 players/.test(entry), 'in yellow, the list shows the match is on, with 3 players');
  await dan.page.locator('#games li', { hasText: "Ana's game" }).click();
  await dan.page.fill('#codeInput', code);
  await dan.page.click('#joinBtn');
  await dan.page.waitForSelector('#play:not([hidden])', { timeout: 10000 });
  check(await dan.page.isVisible('#dead'), 'Dan enters the match waiting to respawn');
  await ana.page.waitForFunction(() => window.__bt.state.players.length === 4);
  check(true, 'the host lists 4 players');

  step("Dan zooms in on Bor's shirt far away");
  await dan.page.waitForSelector('#dead', { state: 'hidden', timeout: 10000 });
  await dan.page.waitForTimeout(600);
  check(!(await dan.page.$('#crosshair.locked')), 'at 1× the far shirt is too small to lock');
  await dan.page.click('#zoomBtn');
  check((await dan.page.textContent('#zoomStep')) === '2×', 'the button shows 2×');
  await dan.page.waitForSelector('#crosshair.locked', { timeout: 3000 });
  check((await dan.page.textContent('#lockName')) === 'Bor', 'at 2× the crosshair locks on Bor');
  check(await dan.page.isVisible('#scope'), 'with the scope edge');
  await shot(dan, 'zoom.png');
  await fire(dan, 1);
  await bor.page.waitForFunction((id) => window.__bt.state.players.find((p) => p.id === id).hp === 25, bor.id, {
    timeout: 5000,
  });
  check(true, 'a zoomed shot hits for the usual 25: Bor at 25');
  await dan.page.click('#zoomBtn');
  check((await dan.page.textContent('#zoomStep')) === '4×', 'then 4×');
  await dan.page.click('#zoomBtn');
  check((await dan.page.textContent('#zoomStep')) === '1×', 'and back to 1×');
  await dan.page.waitForSelector('#crosshair:not(.locked)', { timeout: 3000 });
  check(true, 'where the far shirt no longer locks');

  step("Ana's phone dies mid-match");
  await ana.browser.close();
  phones.splice(phones.indexOf(ana), 1);
  const t0 = Date.now();
  await bor.page.waitForFunction((id) => window.__bt.state?.host === id, bor.id, { timeout: 12000 });
  await cid.page.waitForFunction((id) => window.__bt.state?.host === id, bor.id, { timeout: 12000 });
  check(true, `Bor hosts on both phones after ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  check((await hpOf(cid, bor.id)) === 25, 'the match goes on: Bor still at 25');
  check(
    (await bt(cid, (id) => window.__bt.state.players.find((p) => p.id === id).connected, ana.id)) ===
      false,
    'Ana is shown as left',
  );
  check((await bt(bor, () => window.__bt.state.phase)) === 'playing', 'still playing');
  await shot(cid, 'takeover.png');

  step('Dan leaves: of three players, two play on');
  await dan.browser.close();
  phones.splice(phones.indexOf(dan), 1);
  await bor.page.waitForFunction(
    (id) => window.__bt.state.players.find((p) => p.id === id)?.connected === false,
    dan.id,
    { timeout: 10000 },
  );
  await bor.page.waitForTimeout(2000);
  check((await bt(bor, () => window.__bt.state.phase)) === 'playing', 'still playing');
  check((await bt(cid, () => window.__bt.state.stopsIn)) === 0, 'no countdown with two left');

  step('Cid finishes Bor under the new host');
  await cid.page.waitForSelector('#crosshair.locked');
  await fire(cid, 2);
  await bor.page.waitForSelector('#dead:not([hidden])', { timeout: 5000 });
  check(
    (await bt(bor, (id) => window.__bt.state.players.find((p) => p.id === id).kills, cid.id)) === 1,
    'Cid has 1 elimination',
  );
  await shot(bor, 'eliminated.png');

  step('Cid leaves too: alone, Bor sees the match stop');
  const t1 = Date.now(); // before the close: Cid's socket drops as soon as it starts
  await cid.browser.close();
  phones.splice(phones.indexOf(cid), 1);
  await bor.page.waitForFunction(() => /stopping in/.test(document.getElementById('goal').textContent), null, {
    timeout: 10000,
  });
  check(await bor.page.isVisible('#deadAlone'), 'Bor sees the countdown, also while eliminated');
  await shot(bor, 'alone.png');
  await bor.page.waitForSelector('#lobby:not([hidden])', { timeout: 15000 });
  check(/match stopped/.test(await bor.page.textContent('#notice')), 'the match stops back to the lobby, and says why');
  check(Date.now() - t1 >= 9000, `after the 10 s wait (${((Date.now() - t1) / 1000).toFixed(1)} s)`);
  check(await bor.page.isDisabled('#startBtn'), 'alone, Bor cannot start another match');

  console.log('\nE2E PASSED');
} catch (e) {
  console.error(`\n${e.stack || e}`);
  for (const p of phones) await shot(p, `fail-${p.name}.png`).catch(() => {});
  process.exitCode = 1;
} finally {
  for (const p of phones) await p.browser.close().catch(() => {});
  server.kill();
  fs.rmSync(tmp, { recursive: true, force: true });
}
