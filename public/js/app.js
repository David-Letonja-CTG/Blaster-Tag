import { PRESETS, aimAt, hsvToCss, sampleShirt, tooSimilar } from './color.js';
import { sfx, unlockAudio } from './sound.js';
import { Room, CONNECT_MS } from './net/room.js';
import { isCode } from './net/signal.js';
import { drawQr, scanQr } from './qr.js';
import { RULES } from './game.js';
import {
  currentHeading,
  currentView,
  setHeadingForTest,
  shooterDirection,
  startCompass,
} from './compass.js';
import { DRILL, Drill, angleBetween, wrap180 } from './practice.js';

// ---- tuning (each phone's own; the host owns health and scores) ----
const MAG_SIZE = 10;
const RELOAD_MS = 1800;
const FIRE_GAP_MS = 220;
const SAMPLE = 40; // the crosshair circle is read as a SAMPLE×SAMPLE image
// The joiner can't see when the host scans the reply, so it waits longer than the host's 15 s.
const JOIN_WAIT_MS = 45000;
const NO_LINK =
  "Couldn't connect. Are both phones on the same Wi-Fi? Guest Wi-Fi often blocks this.";

const DEBUG = new URLSearchParams(location.search).has('debug');
const $ = (id) => document.getElementById(id);
const screens = ['join', 'scan', 'qrscan', 'qrshow', 'lobby', 'play', 'over', 'drill'];

// ---- this phone's player (remembered) ----
const store = {
  get name() {
    return localStorage.getItem('bt.name') ?? '';
  },
  set name(v) {
    localStorage.setItem('bt.name', v);
  },
  get color() {
    try {
      return JSON.parse(localStorage.getItem('bt.color') ?? 'null');
    } catch {
      return null;
    }
  },
  set color(v) {
    localStorage.setItem('bt.color', JSON.stringify(v));
  },
};
const myId =
  localStorage.getItem('bt.id') ??
  (() => {
    const id = crypto.randomUUID();
    localStorage.setItem('bt.id', id);
    return id;
  })();
const profile = () => ({ name: store.name || 'Player', color: store.color });

/** @type {Room | null} */
let room = null;
let state = null; // the host's last snapshot
let stateAt = 0;
let chosenColor = store.color;
let killChoice = 5;
/**
 * Screens that are not the match's own: 'join' | 'shirt' | 'joinScan' | 'reply' | 'invite' |
 * 'replyScan' | 'practice' | 'drill' (practice results), or null to follow the match (lobby,
 * play, over).
 */
let ui = 'join';
let editing = false; // on the join screen while in a room

const me = () => state?.players.find((p) => p.id === myId);
const player = (id) => state?.players.find((p) => p.id === id);

// ---- the room ----
function newRoom() {
  room?.leave();
  state = null;
  room = new Room({
    id: myId,
    profile,
    onState(snap) {
      const before = me();
      state = snap;
      stateAt = performance.now();
      const after = me();
      if (before && after && before.hp <= 0 && after.hp > 0) {
        sfx.respawn();
        refill();
      }
      if (snap.phase === 'playing' && !wasPlaying) refill();
      wasPlaying = snap.phase === 'playing';
      render();
    },
    onEvent(ev) {
      if (ev.t === 'hit') onHit(ev);
      else if (ev.t === 'shot' && ev.by !== myId && state?.phase === 'playing') sfx.distantShot();
    },
    onHostChange(hostId, previous) {
      if (!previous) return;
      if (hostId === myId) notice('You are hosting now — keep the game open');
      else notice(`${player(hostId)?.name ?? 'Another phone'} is hosting now`);
      render();
    },
    onJoined() {
      clearTimeout(joinTimer);
      ui = null;
      render();
    },
    onFail(reason) {
      leaveRoom(reason === 'full' ? 'The game is full.' : 'Lost the game: nobody is hosting.');
    },
  });
  return room;
}
let wasPlaying = false;

function leaveRoom(error) {
  room?.leave();
  room = null;
  state = null;
  ui = 'join';
  editing = false;
  $('joinErr').hidden = !error;
  $('joinErr').textContent = error ?? '';
  render();
}

// ---- screens ----
function show(name) {
  for (const s of screens) $(s).hidden = s !== name;
}

function render() {
  const practicing = ui === 'practice';
  $('play').classList.toggle('practice', practicing);
  $('quitBtn').hidden = !practicing;
  if (practicing) {
    show('play');
    renderPractice();
  } else if (ui === 'drill') {
    show('drill');
    renderDrill();
  } else if (ui === 'join' || (ui === null && (!room || !state)) || editing) {
    show('join');
    renderJoin();
  } else if (ui === 'shirt') show('scan');
  else if (ui === 'joinScan' || ui === 'replyScan') show('qrscan');
  else if (ui === 'reply' || ui === 'invite') show('qrshow');
  else if (state.phase === 'lobby') {
    show('lobby');
    renderLobby();
  } else if (state.phase === 'playing') {
    show('play');
    renderPlay();
  } else {
    show('over');
    renderOver();
  }
  updateCamera();
}

// ---- join: name and shirt ----
function renderJoin() {
  const sw = $('swatches');
  if (!sw.childElementCount) {
    for (const p of PRESETS) {
      const b = document.createElement('button');
      b.className = 'swatch';
      b.style.background = hsvToCss(p);
      b.textContent = p.name;
      b.onclick = () => {
        chosenColor = { h: p.h, s: p.s, v: p.v, name: p.name };
        renderJoin();
      };
      sw.append(b);
    }
  }
  [...sw.children].forEach((b, i) =>
    b.classList.toggle('on', !!chosenColor && chosenColor.name === PRESETS[i].name),
  );
  $('chosenDot').style.background = chosenColor ? hsvToCss(chosenColor) : '#333';
  $('chosenText').textContent = chosenColor
    ? chosenColor.name
      ? `${chosenColor.name} shirt`
      : 'Scanned shirt colour'
    : 'Pick or scan your shirt colour';
  $('startBtns').hidden = editing;
  $('saveBtn').hidden = !editing;
  for (const b of ['hostBtn', 'joinBtn', 'saveBtn']) $(b).disabled = !chosenColor;
}

function saveProfile() {
  unlockAudio();
  store.name = $('name').value.trim() || 'Player';
  store.color = chosenColor;
  $('joinErr').hidden = true;
  requestWakeLock();
  // iPhone asks for motion access only during a tap: for the damage direction arc.
  startCompass();
}

$('name').value = store.name;
$('hostBtn').onclick = () => {
  saveProfile();
  newRoom().host();
  ui = null;
  render();
};
$('joinBtn').onclick = () => {
  saveProfile();
  ui = 'joinScan';
  render();
};
$('saveBtn').onclick = () => {
  saveProfile();
  editing = false;
  room?.send({ t: 'hello', ...profile() });
  render();
};

// ---- scanning one's own shirt ----
$('scanBtn').onclick = () => {
  ui = 'shirt';
  render();
};
$('scanCancel').onclick = () => {
  ui = room ? null : 'join';
  render();
};
let scanFacing = 'user';
let scanned = null;
$('flipBtn').onclick = () => {
  scanFacing = scanFacing === 'user' ? 'environment' : 'user';
  stopCamera();
  updateCamera();
};
$('scanUse').onclick = () => {
  chosenColor = scanned;
  ui = room ? null : 'join';
  render();
};

// ---- joining by QR (spec: phone-hosting) ----
let scanner = null;
let joinTimer = 0;

/** The joiner scanned something: the host's invite starts the join. */
async function onJoinScan(text) {
  if (!isCode(text, 'offer')) {
    $('qrHint').textContent = isCode(text)
      ? "That's a player's reply. Scan the host's code."
      : "That's not a Blaster Tag code. Scan the host's code.";
    return false;
  }
  $('qrHint').textContent = 'Got it…';
  try {
    const reply = await newRoom().join(text); // the camera is still on: real addresses
    showQr('reply', reply);
    clearTimeout(joinTimer);
    joinTimer = setTimeout(() => leaveRoom(NO_LINK), JOIN_WAIT_MS);
  } catch {
    leaveRoom('That code could not be used. Ask the host to show a new one.');
  }
  return true;
}

/** The host scanned something: a player's reply completes their join. */
function onReplyScan(text) {
  if (!isCode(text, 'answer')) {
    $('qrHint').textContent = isCode(text)
      ? "That's your own code. Scan the new player's reply."
      : "That's not a Blaster Tag code. Scan the new player's reply.";
    return false;
  }
  ui = 'invite';
  render();
  $('qrCanvas').classList.add('dim');
  status('Connecting…');
  $('showPrimary').hidden = true;
  room
    .acceptReply(text)
    .then((id) => {
      ui = null;
      render();
      notice(`${player(id)?.name ?? 'A player'} joined`);
    })
    .catch(() => {
      status(NO_LINK, true);
      $('showPrimary').hidden = false;
      $('showPrimary').textContent = 'Try again';
      $('showPrimary').onclick = startInvite;
    });
  return true;
}

function showQr(kind, code) {
  ui = kind;
  render();
  const canvas = $('qrCanvas');
  canvas.classList.remove('dim');
  canvas.dataset.code = DEBUG ? code : '';
  drawQr(canvas, code);
  $('showStatus').hidden = true;
  if (kind === 'reply') {
    $('showTitle').textContent = 'Show this to the host';
    $('showText').textContent = 'The host taps "Scan reply" and scans this code.';
    $('showPrimary').hidden = true;
    $('showBack').textContent = 'Cancel';
    $('showBack').onclick = () => leaveRoom();
    status('Waiting for the host…');
  } else {
    $('showTitle').textContent = 'Add a player';
    $('showText').textContent = 'The new player taps "Join game" and scans this code.';
    $('showPrimary').hidden = false;
    $('showPrimary').textContent = 'Scan reply';
    $('showPrimary').onclick = () => {
      ui = 'replyScan';
      render();
    };
    $('showBack').textContent = 'Done';
    $('showBack').onclick = () => {
      ui = null;
      render();
    };
  }
}

async function startInvite() {
  ui = 'invite';
  render();
  $('showTitle').textContent = 'Add a player';
  $('showText').textContent = '';
  $('qrCanvas').classList.add('dim');
  $('qrCanvas').dataset.code = '';
  $('showPrimary').hidden = true;
  status('Making a code…');
  // Browsers only show the phone's real Wi-Fi address while the camera is allowed.
  await cameraReady;
  try {
    showQr('invite', await room.makeInvite());
  } catch {
    status('Could not make a code. Is Wi-Fi on?', true);
  }
}
$('addBtn').onclick = startInvite;
$('addBtn2').onclick = startInvite;

$('qrCancel').onclick = () => {
  ui = ui === 'replyScan' ? 'invite' : 'join';
  render();
  if (ui === 'invite') startInvite();
};

function status(text, bad) {
  $('showStatus').hidden = false;
  $('showStatus').textContent = text;
  $('showStatus').classList.toggle('bad', !!bad);
}

// ---- lobby ----
function renderLobby() {
  const list = $('lobbyPlayers');
  list.replaceChildren(
    ...state.players.map((p) => {
      const li = document.createElement('li');
      li.className = (p.id === myId ? 'me ' : '') + (p.connected ? '' : 'off');
      if (p.color) li.style.setProperty('--pc', hsvToCss(p.color));
      li.append(text(String(p.seat + 1).padStart(2, '0'), 'seat'), dot(p.color), text(p.name, 'grow'));
      if (p.id === state.host) li.append(text('HOST', 'host'));
      if (p.id === myId) li.append(text('you', 'tag'));
      else if (!p.connected) li.append(text('left', 'tag'));
      return li;
    }),
  );
  const hosting = state.host === myId;
  $('addBtn').hidden = !hosting;
  $('hostLine').textContent = hosting
    ? 'You are hosting. Keep the game open; if your phone leaves, another phone takes over.'
    : `Hosted by ${player(state.host)?.name ?? '…'}. Ask them to add new players.`;

  const mine = me();
  const clash = state.players.find(
    (p) => p.id !== myId && p.connected && tooSimilar(p.color, mine?.color),
  );
  $('lobbyWarn').hidden = !clash;
  if (clash)
    $('lobbyWarn').textContent = `⚠ Your shirt looks a lot like ${clash.name}'s — the game may mix you up. Swap shirts if you can.`;

  const choices = $('killChoices');
  if (!choices.childElementCount) {
    killChoice = state.killsToWin;
    for (const k of state.killChoices) {
      const b = document.createElement('button');
      b.className = 'btn';
      b.textContent = k;
      b.onclick = () => {
        killChoice = k;
        renderLobby();
      };
      choices.append(b);
    }
  }
  [...choices.children].forEach((b) =>
    b.classList.toggle('on', Number(b.textContent) === killChoice),
  );

  const ready = state.players.filter((p) => p.connected && p.color).length;
  $('startBtn').disabled = ready < 2;
  $('startHint').textContent =
    ready < 2 ? 'Waiting for at least one more player…' : 'Anyone can start. Spread out first!';
}
$('startBtn').onclick = () => {
  unlockAudio();
  room.send({ t: 'start', killsToWin: killChoice });
};
$('changeShirt').onclick = () => {
  editing = true;
  chosenColor = store.color;
  render();
};
$('leaveBtn').onclick = () => leaveRoom();

// ---- over ----
function renderOver() {
  const w = player(state.winner);
  $('winner').replaceChildren(
    ...(w
      ? [crown(), dot(w.color, true), text(w.id === myId ? 'You win!' : `${w.name} wins!`)]
      : []),
  );
  if (w) $('winner').style.setProperty('--pc', hsvToCss(w.color));
  $('finalScores').replaceChildren(
    ...[...state.players]
      .sort((a, b) => b.kills - a.kills || a.deaths - b.deaths)
      .map((p, rank) => {
        const li = document.createElement('li');
        li.className = (p.id === myId ? 'me ' : '') + (p.id === state.winner ? 'won' : '');
        if (p.color) li.style.setProperty('--pc', hsvToCss(p.color));
        li.append(
          text(String(rank + 1), 'rank'),
          dot(p.color),
          text(p.name, 'grow'),
          text(`${p.kills} / ${p.deaths}`, 'num'),
        );
        return li;
      }),
  );
  $('addBtn2').hidden = state.host !== myId;
}
$('lobbyBtn').onclick = () => room.send({ t: 'lobby' });

// ---- the match ----
let ammo = MAG_SIZE;
let reloading = false;
let lastFire = 0;
let lockedId = null;
let killedBy = null;
let lastKillAt = -Infinity;
let streak = 0;
const STREAK_MS = 8000;
const STREAK_NAMES = ['', '', 'DOUBLE!', 'TRIPLE!'];
// Where the muzzle is in the blaster picture (written by art/render_blaster.py).
let muzzleAt = { muzzleX: 0.5, muzzleY: 0.4 };
fetch('img/blaster.json')
  .then((r) => r.json())
  .then((j) => (muzzleAt = j))
  .catch(() => {});

function refill() {
  ammo = MAG_SIZE;
  reloading = false;
  renderAmmo();
}

function renderPlay() {
  const m = me();
  if (!m) return;
  const hp = Math.max(0, m.hp / state.maxHp);
  $('hpFill').style.width = `${hp * 100}%`;
  $('hpFill').classList.toggle('low', hp <= 0.25);
  // One segment per hit the player can take (spec: look / match visor).
  $('hpBar').style.setProperty('--segs', String(Math.max(1, Math.round(state.maxHp / RULES.damage))));
  $('hpNum').textContent = String(Math.max(0, m.hp));
  $('hpNum').classList.toggle('low', hp <= 0.25);
  $('goal').textContent = `First to ${state.killsToWin}`;
  const best = Math.max(0, ...state.players.map((p) => p.kills));
  $('scores').replaceChildren(
    ...state.players
      .filter((p) => p.connected || p.kills)
      .map((p) => {
        const c = document.createElement('div');
        c.className =
          'chip' +
          (p.id === myId ? ' me' : '') +
          (p.hp <= 0 ? ' down' : '') +
          (best > 0 && p.kills === best ? ' lead' : '');
        c.append(dot(p.color), text(p.name), text(String(p.kills), 'num'));
        return c;
      }),
  );
  $('dead').hidden = m.hp > 0;
  $('deadTitle').textContent = 'ELIMINATED';
  $('play').classList.toggle('down', m.hp <= 0);
  $('lowhp').classList.toggle('on', m.hp > 0 && hp <= 0.25);
  if (m.hp <= 0) {
    const by = player(killedBy);
    $('deadBy').replaceChildren(...(by ? [text('by'), dot(by.color), text(by.name)] : []));
  }
  renderAmmo();
}

function renderAmmo() {
  const el = $('ammo');
  if (el.childElementCount !== MAG_SIZE) {
    el.replaceChildren(...Array.from({ length: MAG_SIZE }, () => document.createElement('i')));
  }
  [...el.children].forEach((i, n) => i.classList.toggle('used', n >= ammo));
  $('reloadBtn').classList.toggle('busy', reloading);
  $('blaster').classList.toggle('reloading', reloading);
  $('ammoNum').textContent = reloading ? 'RELOADING' : `${ammo}/${MAG_SIZE}`;
  $('ammoNum').classList.toggle('empty', !reloading && ammo === 0);
}

function reload() {
  if (reloading || ammo === MAG_SIZE) return;
  reloading = true;
  $('reloadBtn').style.setProperty('--reload', `${RELOAD_MS}ms`);
  sfx.reload();
  renderAmmo();
  setTimeout(() => {
    reloading = false;
    ammo = MAG_SIZE;
    renderAmmo();
  }, RELOAD_MS);
}

function fire() {
  const practicing = ui === 'practice';
  const now = performance.now();
  if (practicing) {
    if (!drill?.running(now) || drill.isDown(now)) return;
  } else {
    const m = me();
    if (!m || m.hp <= 0 || state.phase !== 'playing') return;
  }
  if (now - lastFire < FIRE_GAP_MS || reloading) return;
  if (ammo <= 0) {
    sfx.empty();
    reload();
    return;
  }
  lastFire = now;
  ammo--;
  renderAmmo();
  sfx.fire();
  shootEffects();
  $('tapHint').hidden = true;
  const target = practicing ? null : readAim(); // read the frame at the moment of the shot
  if (practicing) practiceShot(now);
  else if (target) {
    // A faint marker at once; the full one comes with the host's confirmation.
    const hm = $('hitmark');
    hm.classList.remove('go', 'kill');
    restart(hm, 'pending');
    room.send({ t: 'hit', target, dir: currentHeading() });
  } else room.send({ t: 'shot' });
  if (ammo === 0) setTimeout(reload, 250);
}

/** Recoil, muzzle flash, and the beam from the blaster's muzzle to the crosshair. */
function shootEffects() {
  const b = $('blaster').getBoundingClientRect();
  const mx = b.left + b.width * muzzleAt.muzzleX;
  const my = b.top + b.height * muzzleAt.muzzleY;
  const ch = $('crosshair').getBoundingClientRect();
  const cx = ch.left + ch.width / 2;
  const cy = ch.top + ch.height / 2;
  const beam = $('beam');
  beam.style.left = `${mx}px`;
  beam.style.top = `${my - Math.hypot(cx - mx, cy - my)}px`;
  beam.style.height = `${Math.hypot(cx - mx, cy - my)}px`;
  beam.style.transform = `rotate(${Math.atan2(cx - mx, my - cy)}rad)`;
  const muzzle = $('muzzle');
  muzzle.style.left = `${mx}px`;
  muzzle.style.top = `${my}px`;
  restart($('blaster'), 'kick');
  restart(muzzle, 'go');
  restart(beam, 'go');
  restart($('flash'), 'go');
}

$('play').addEventListener('pointerdown', (e) => {
  unlockAudio();
  if (e.target === $('reloadBtn')) return;
  fire();
});
$('quitBtn').addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  quitPractice();
});
$('reloadBtn').addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  reload();
});

function onHit(ev) {
  const by = player(ev.by);
  const target = player(ev.target);
  if (ev.target === myId) {
    sfx.hurt();
    navigator.vibrate?.(ev.killed ? [120, 60, 300] : 150);
    restart($('hurt'), 'go');
    showArc(ev.dir);
    if (ev.killed) killedBy = ev.by;
    else toast(`Hit by ${by?.name ?? '?'}`, by?.color);
  } else if (ev.by === myId) {
    myHit(ev.damage, ev.killed);
    if (ev.killed) toast(`You eliminated ${target?.name ?? '?'}!`, target?.color);
  } else if (ev.killed) {
    toast(`${by?.name} eliminated ${target?.name}`);
  }
}

/** The shooter's side of a hit: marker, damage number, sound, multi-kill callouts. */
function myHit(damage, killed) {
  const hm = $('hitmark');
  hm.classList.remove('pending');
  hm.classList.toggle('kill', killed);
  restart(hm, 'go');
  damageNumber(damage, killed);
  if (!killed) {
    sfx.hitConfirm();
    return;
  }
  sfx.kill();
  const now = performance.now();
  streak = now - lastKillAt <= STREAK_MS ? streak + 1 : 1;
  lastKillAt = now;
  if (streak >= 2) {
    $('streak').textContent = STREAK_NAMES[streak] ?? 'RAMPAGE!';
    restart($('streak'), 'go');
  }
}

function damageNumber(damage, killed) {
  const d = document.createElement('div');
  d.className = 'dmg' + (killed ? ' kill' : '');
  d.textContent = `−${damage}`;
  d.addEventListener('animationend', () => d.remove());
  $('play').append(d);
}

/** A red arc toward the shooter, from both phones' compass headings (spec: where a hit came from). */
function showArc(shooterHeading) {
  const mine = currentHeading();
  if (shooterHeading == null || mine === null) return;
  showArcAt(shooterDirection(shooterHeading, mine));
}

/** The red arc at `angle` degrees: 0 at the top, clockwise. */
function showArcAt(angle) {
  const arc = $('arc');
  arc.dataset.angle = String(Math.round(angle));
  arc.style.transform = `rotate(${angle}deg)`;
  restart(arc, 'go');
}

let toastTimer = 0;
function toast(msg, color) {
  const t = $('toast');
  t.textContent = msg;
  t.style.color = color ? hsvToCss(color) : '#fff';
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 1600);
}

let noticeTimer = 0;
function notice(msg, bad) {
  const n = $('notice');
  n.textContent = msg;
  n.classList.toggle('bad', !!bad);
  n.classList.add('on');
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => n.classList.remove('on'), 3500);
}

// ---- camera ----
let stream = null;
let streamFor = null;
let cameraReady = Promise.resolve();

/** Which camera the current screen needs: [key, facing, video] or null. */
function cameraWanted() {
  if (ui === 'shirt') return [`shirt:${scanFacing}`, scanFacing, $('scanVideo')];
  if (ui === 'joinScan' || ui === 'replyScan') return [ui, 'environment', $('qrVideo')];
  // Hidden while the host shows a code: keeps the phone's real Wi-Fi address in the code.
  if (ui === 'invite') return ['invite', 'environment', $('inviteVideo')];
  if (ui === 'reply') return ['reply', 'environment', $('inviteVideo')];
  if ((ui === null && state?.phase === 'playing') || ui === 'practice')
    return ['play', 'environment', $('playVideo')];
  return null;
}

function updateCamera() {
  const want = cameraWanted();
  const key = want?.[0] ?? null;
  if (key === streamFor) return;
  stopCamera();
  if (!want) return;
  const [, facing, video] = want;
  streamFor = key;
  cameraReady = (async () => {
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      if (streamFor !== key) {
        s.getTracks().forEach((t) => t.stop());
        return;
      }
      stream = s;
      video.srcObject = s;
      video.style.transform = facing === 'user' ? 'scaleX(-1)' : '';
      await video.play().catch(() => {});
      $('camErr').hidden = true;
      if (key === 'joinScan' || key === 'replyScan') {
        $('qrTitle').textContent =
          key === 'joinScan' ? "Scan the host's code" : "Scan the new player's reply";
        $('qrHint').textContent = 'Hold the code inside the square.';
        scanner = scanQr(video, key === 'joinScan' ? onJoinScan : onReplyScan);
      }
    } catch (err) {
      const msg = !window.isSecureContext
        ? 'The camera needs an https:// page.'
        : `No camera: ${err.message || err.name}. Allow camera access and reload.`;
      $('camErr').textContent = msg;
      $('camErr').hidden = key !== 'play';
      $('scanText').textContent = msg;
      $('qrHint').textContent = msg;
    }
  })();
}

function stopCamera() {
  scanner?.stop();
  scanner = null;
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  streamFor = null;
}

const canvas = document.createElement('canvas');
canvas.width = canvas.height = SAMPLE;
const g = canvas.getContext('2d', { willReadFrequently: true });

/** Reads the square of the video under an on-screen box of `sizePx` centred at (cx, cy). */
function readBox(video, cx, cy, sizePx) {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return null;
  const r = video.getBoundingClientRect();
  // object-fit: cover — one scale for both axes, the overflow cropped evenly.
  const scale = Math.max(r.width / vw, r.height / vh);
  const size = sizePx / scale;
  const sx = vw / 2 + (cx - r.left - r.width / 2) / scale - size / 2;
  const sy = vh / 2 + (cy - r.top - r.height / 2) / scale - size / 2;
  g.drawImage(video, sx, sy, size, size, 0, 0, SAMPLE, SAMPLE);
  return g.getImageData(0, 0, SAMPLE, SAMPLE).data;
}

function readAim() {
  if (!state || state.phase !== 'playing') return null;
  const ch = $('crosshair').getBoundingClientRect();
  const data = readBox($('playVideo'), ch.left + ch.width / 2, ch.top + ch.height / 2, ch.width);
  if (!data) return null;
  const targets = state.players
    .filter((p) => p.id !== myId && p.hp > 0 && p.color)
    .map((p) => ({ id: p.id, color: p.color }));
  return aimAt(data, SAMPLE, targets);
}

function readScan() {
  const box = document.querySelector('#scan .scanBox').getBoundingClientRect();
  const data = readBox(
    $('scanVideo'),
    box.left + box.width / 2,
    box.top + box.height / 2,
    box.width,
  );
  return data ? sampleShirt(data) : null;
}

// ---- target practice (spec: practice) ----
const VIEW_FOV = 60; // degrees of the rear camera's picture from the screen's top to bottom
const BEST_KEY = 'bt.practiceBest';
let drill = null;
let lastView = { yaw: 0, pitch: 0 };
let testView = null; // the automated test points the view by hand
let lockedDrone = null;
let drillResult = null;
const droneEls = new Map();

$('practiceBtn').onclick = async () => {
  unlockAudio();
  requestWakeLock();
  // iPhone asks for motion access during the tap; then give the sensors a moment to report.
  await startCompass();
  for (let i = 0; i < 10 && !currentView(); i++) await new Promise((r) => setTimeout(r, 60));
  startPractice();
};
$('drillAgain').onclick = () => startPractice();
$('drillBack').onclick = () => {
  ui = 'join';
  render();
};

function startPractice() {
  const v = currentView();
  if (v) lastView = v;
  drill = new Drill({ now: performance.now(), wide: !!v, startYaw: v?.yaw ?? 0 });
  ammo = MAG_SIZE;
  reloading = false;
  streak = 0;
  lockedDrone = undefined;
  clearDrones();
  ui = 'practice';
  render();
}

function quitPractice() {
  drill = null;
  clearDrones();
  ui = 'join';
  render();
}

function endPractice() {
  const best = Number(localStorage.getItem(BEST_KEY)) || 0;
  const newBest = drill.score > best;
  if (newBest) localStorage.setItem(BEST_KEY, String(drill.score));
  drillResult = {
    score: drill.score,
    hits: drill.hits,
    shots: drill.shots,
    accuracy: drill.accuracy,
    downs: drill.downs,
    best: Math.max(best, drill.score),
    newBest,
  };
  drill = null;
  clearDrones();
  ui = 'drill';
  render();
}

function renderPractice() {
  renderPracticeHealth();
  $('camErr').hidden = true;
  $('droneArrow').hidden = true;
  renderAmmo();
}

function renderDrill() {
  const r = drillResult;
  if (!r) return;
  $('drillScore').textContent = String(r.score);
  $('drillNew').hidden = !r.newBest;
  $('drillAcc').textContent = `${Math.round(r.accuracy * 100)}%`;
  $('drillHits').textContent = `${r.hits} / ${r.shots}`;
  $('drillDowns').textContent = String(r.downs);
  $('drillBest').textContent = String(r.best);
}

/** What the drones did this frame (spec: practice / drones fire back). */
function droneEvent(ev, view) {
  if (ev.t === 'charge') {
    droneEl(ev.drone.id).classList.add('charging');
    sfx.charge();
  } else if (ev.t === 'shot') {
    droneEls.get(ev.drone.id)?.classList.remove('charging');
    sfx.hurt();
    navigator.vibrate?.(ev.downed ? [120, 60, 300] : 150);
    restart($('hurt'), 'go');
    // The arc points to the drone as it sits around the player: no compass needed.
    const at = drill.dronesAt(performance.now()).find((p) => p.drone.id === ev.drone.id);
    if (at) showArcAt(Math.atan2(wrap180(at.yaw - view.yaw), at.pitch - view.pitch) * (180 / Math.PI));
    if (!ev.downed) toast('Hit by a drone');
  } else if (ev.t === 'up') {
    sfx.respawn();
    refill();
  }
  renderPracticeHealth();
}

/** The player's health and the DOWNED overlay during practice. */
function renderPracticeHealth() {
  if (!drill) return;
  const now = performance.now();
  const hp = drill.hp / DRILL.playerHp;
  $('hpFill').style.width = `${hp * 100}%`;
  $('hpFill').classList.toggle('low', hp <= 0.25);
  $('hpBar').style.setProperty('--segs', String(Math.round(DRILL.playerHp / DRILL.damage)));
  $('hpNum').textContent = String(drill.hp);
  $('hpNum').classList.toggle('low', hp <= 0.25);
  const down = drill.isDown(now);
  $('play').classList.toggle('down', down);
  $('lowhp').classList.toggle('on', !down && hp <= 0.25);
  $('dead').hidden = !down;
  if (down) {
    $('deadTitle').textContent = 'DOWNED';
    $('deadBy').replaceChildren(text('by a drone'));
  }
}

/** Where the camera looks: the sensors with them, straight ahead without. */
function practiceView() {
  if (testView) return testView;
  if (!drill?.wide) return { yaw: 0, pitch: 0 };
  const v = currentView();
  if (v) lastView = v;
  return lastView;
}

/** The crosshair circle's radius, in degrees of view. */
function aimRadius() {
  return ($('crosshair').getBoundingClientRect().width / 2) * (VIEW_FOV / innerHeight);
}

function practiceShot(now) {
  const hit = drill.shoot(practiceView(), aimRadius(), now);
  if (!hit) return;
  const el = droneEls.get(hit.drone.id);
  if (el) restart(el, 'hit');
  myHit(hit.damage, hit.killed);
}

function clearDrones() {
  for (const el of droneEls.values()) el.remove();
  droneEls.clear();
  $('droneArrow').hidden = true;
  // Leave the crosshair as a match expects it.
  lockedDrone = undefined;
  lockedId = null;
  $('crosshair').classList.remove('locked');
  $('crosshair').style.setProperty('--c', '#ffffffcc');
  $('tag').classList.remove('on');
  $('goal').classList.remove('hurry');
}

function droneEl(id) {
  let el = droneEls.get(id);
  if (!el) {
    el = document.createElement('div');
    el.className = 'drone';
    el.innerHTML = '<i class="rotor l"></i><i class="rotor r"></i><b class="body"><b class="eye"></b></b>';
    $('drones').append(el);
    droneEls.set(id, el);
  }
  return el;
}

function practiceFrame() {
  const now = performance.now();
  if (!drill) return;
  if (!drill.running(now)) {
    endPractice();
    return;
  }
  const events = drill.tick(now);
  const view = practiceView();
  const degPerPx = VIEW_FOV / innerHeight;
  const ch = $('crosshair').getBoundingClientRect();
  const cx = ch.left + ch.width / 2;
  const cy = ch.top + ch.height / 2;
  for (const ev of events) droneEvent(ev, view);
  if (drill.isDown(now)) {
    const left = drill.downUntil - now;
    $('deadCount').textContent = String(Math.ceil(left / 1000));
    $('deadRing').style.setProperty('--p', String(left / DRILL.downMs));
  }

  // Drones, placed by the view; the destroyed ones burst and go.
  const live = new Set();
  let onScreen = false;
  let nearest = null;
  for (const p of drill.dronesAt(now)) {
    live.add(p.drone.id);
    const x = cx + wrap180(p.yaw - view.yaw) / degPerPx;
    const y = cy - (p.pitch - view.pitch) / degPerPx;
    const el = droneEl(p.drone.id);
    el.style.transform = `translate(${x}px, ${y}px)`;
    el.style.setProperty('--hp', String(p.drone.hp / DRILL.hp));
    if (x > -40 && x < innerWidth + 40 && y > -40 && y < innerHeight + 40) onScreen = true;
    const dist = angleBetween(p, view);
    if (!nearest || dist < nearest.dist) nearest = { p, dist };
  }
  for (const [id, el] of droneEls) {
    if (live.has(id)) continue;
    droneEls.delete(id);
    el.classList.add('boom');
    el.addEventListener('animationend', () => el.remove(), { once: true });
  }

  // The edge arrow toward the nearest drone when none is in view.
  const arrow = $('droneArrow');
  arrow.hidden = onScreen || !nearest;
  if (!onScreen && nearest) {
    const dx = wrap180(nearest.p.yaw - view.yaw);
    const dy = nearest.p.pitch - view.pitch;
    const a = Math.atan2(dx, dy); // 0 = up, clockwise
    const r = Math.min(innerWidth, innerHeight) / 2 - 46;
    arrow.style.transform = `translate(${cx + Math.sin(a) * r}px, ${cy - Math.cos(a) * r}px) rotate(${a}rad)`;
  }

  // Lock-on, as on a player.
  const d = drill.aimed(view, aimRadius(), now);
  if (d?.id !== lockedDrone) {
    lockedDrone = d?.id;
    $('crosshair').classList.toggle('locked', !!d);
    $('crosshair').style.setProperty('--c', d ? '#ff5470' : '#ffffffcc');
    $('tag').classList.toggle('on', !!d);
    $('lockName').textContent = d ? 'DRONE' : '';
    $('lockName').style.color = d ? '#ff5470' : '';
  }
  if (d) {
    const hp = d.hp / DRILL.hp;
    $('tagHp').style.width = `${hp * 100}%`;
    $('tagHp').classList.toggle('low', hp <= 0.25);
  }

  // The timer and score, a few times a second.
  if (frame % 6 === 0) {
    const s = Math.ceil(drill.timeLeft(now) / 1000);
    $('goal').textContent = `Practice · ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    $('goal').classList.toggle('hurry', s <= 10);
    const chip = document.createElement('div');
    chip.className = 'chip me';
    chip.append(text('Drones'), text(String(drill.score), 'num'));
    $('scores').replaceChildren(chip);
  }
}

// ---- frame loop: live lock-on, shirt scan preview, death countdown ----
let frame = 0;
function loop() {
  requestAnimationFrame(loop);
  frame++;
  if (!$('play').hidden && ui === 'practice') practiceFrame();
  else if (!$('play').hidden) {
    if (frame % 2 === 0) {
      const id = readAim();
      if (id !== lockedId) {
        lockedId = id;
        const p = player(id);
        $('crosshair').classList.toggle('locked', !!p);
        $('crosshair').style.setProperty(
          '--c',
          p ? hsvToCss({ ...p.color, s: Math.max(p.color.s, 0.7), v: 1 }) : '#ffffffcc',
        );
        $('tag').classList.toggle('on', !!p);
        $('lockName').textContent = p ? p.name : '';
        $('lockName').style.color = p ? hsvToCss({ ...p.color, v: 1 }) : '';
      }
      // The tag's health follows the host's state while locked.
      const p = lockedId && player(lockedId);
      if (p) {
        const hp = Math.max(0, p.hp / state.maxHp);
        $('tagHp').style.width = `${hp * 100}%`;
        $('tagHp').classList.toggle('low', hp <= 0.25);
      }
    }
    const m = me();
    if (m && m.hp <= 0) {
      const left = Math.max(0, m.respawnIn - (performance.now() - stateAt));
      $('deadCount').textContent = Math.ceil(left / 1000);
      $('deadRing').style.setProperty('--p', String(left / RULES.respawnMs));
    }
  } else if (!$('scan').hidden && frame % 6 === 0) {
    scanned = readScan();
    $('scanUse').disabled = !scanned;
    $('scanDot').style.background = scanned ? hsvToCss(scanned) : '#333';
    if (streamFor)
      $('scanText').textContent = scanned ? 'Got it' : 'Not one clear colour — get closer';
  }
}

// ---- helpers ----
function dot(color, big) {
  const i = document.createElement('i');
  i.className = 'dot' + (big ? ' big' : '');
  if (color) i.style.background = hsvToCss(color);
  return i;
}
function crown() {
  const c = document.createElement('i');
  c.className = 'crown';
  return c;
}
function text(s, cls) {
  const span = document.createElement('span');
  span.textContent = s;
  if (cls) span.className = cls;
  return span;
}
function restart(el, cls) {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}

// Keep the screen on while in a game; the lock is lost whenever the page is hidden.
async function requestWakeLock() {
  try {
    await navigator.wakeLock?.request('screen');
  } catch {
    // not supported or refused: the screen may dim
  }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && room) requestWakeLock();
});

// After the phone turns, Safari can leave the page shifted, with a strip of nothing at an
// edge; the game never scrolls the page itself, so put it back.
addEventListener('orientationchange', () => setTimeout(() => scrollTo(0, 0), 300));
addEventListener('resize', () => scrollTo(0, 0));

// ---- installable and offline (spec: installable-app) ----
if ('serviceWorker' in navigator && !DEBUG) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// ---- start ----
render();
loop();
if (DEBUG) {
  // For the automated match: pass codes as text instead of scanning them.
  window.__bt = {
    get state() {
      return state;
    },
    get room() {
      return room;
    },
    myId,
    readAim,
    code: () => $('qrCanvas').dataset.code,
    scanAsJoiner: (text) => onJoinScan(text),
    scanAsHost: (text) => onReplyScan(text),
    setHeading: (h) => setHeadingForTest(h),
    get drill() {
      return drill;
    },
    setView: (v) => (testView = v),
    finishPractice: () => drill?.finish(performance.now()),
    // Makes the first drone fire on the next frame, as if it had charged.
    droneFires: () => {
      drill.charging = { droneId: drill.drones[0].id, firesAt: performance.now() };
    },
    CONNECT_MS,
  };
}
