import { PRESETS, aimAt, hsvToCss, sampleShirt, tooSimilar } from './color.js';
import { sfx, unlockAudio } from './sound.js';

// ---- tuning (client-side only; the server owns health and scores) ----
const MAG_SIZE = 10;
const RELOAD_MS = 1800;
const FIRE_GAP_MS = 220;
const SAMPLE = 40; // the crosshair circle is read as a SAMPLE×SAMPLE image

const $ = (id) => document.getElementById(id);
const screens = ['join', 'scan', 'lobby', 'play', 'over'];

// ---- local identity ----
const store = {
  get id() {
    return localStorage.getItem('bt.id');
  },
  set id(v) {
    localStorage.setItem('bt.id', v);
  },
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

let joined = false;
let editing = !store.color; // on the join/scan screens
let scanning = false;
let state = null; // the server's last snapshot
let stateAt = 0;
let myId = store.id;
let chosenColor = store.color;
let killChoice = 5;

const me = () => state?.players.find((p) => p.id === myId);
const player = (id) => state?.players.find((p) => p.id === id);

// ---- networking ----
let ws = null;
let retry = 0;

function connect() {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  ws = new WebSocket(`${proto}://${location.host}/ws`);
  showNet('Connecting…');
  ws.onopen = () => {
    retry = 0;
    showNet(null);
    if (joined) sendJoin();
  };
  ws.onclose = () => {
    showNet('Reconnecting…');
    setTimeout(connect, Math.min(4000, 400 * 2 ** retry++));
  };
  ws.onmessage = (e) => onMessage(JSON.parse(e.data));
}

function send(msg) {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
}

function sendJoin() {
  send({ t: 'join', id: myId, name: store.name, color: store.color });
}

function showNet(text) {
  $('net').hidden = !text;
  if (text) $('net').textContent = text;
}

function onMessage(msg) {
  switch (msg.t) {
    case 'welcome':
      myId = msg.id;
      store.id = msg.id;
      break;
    case 'full':
      joined = false;
      editing = true;
      $('joinErr').hidden = false;
      $('joinErr').textContent = 'The game is full.';
      render();
      break;
    case 'state': {
      const before = me();
      state = msg;
      stateAt = performance.now();
      const after = me();
      if (before && after && before.hp <= 0 && after.hp > 0) {
        sfx.respawn();
        ammo = MAG_SIZE;
        reloading = false;
        renderAmmo();
      }
      if (msg.phase === 'playing' && !wasPlaying) {
        ammo = MAG_SIZE;
        reloading = false;
      }
      wasPlaying = msg.phase === 'playing';
      render();
      break;
    }
    case 'hit':
      onHit(msg);
      break;
    case 'shot':
      if (msg.by !== myId && state?.phase === 'playing') sfx.distantShot();
      break;
  }
}
let wasPlaying = false;

// ---- screens ----
function show(name) {
  for (const s of screens) $(s).hidden = s !== name;
}

function render() {
  if (!joined || editing) {
    show(scanning ? 'scan' : 'join');
    renderJoin();
    updateCamera();
    return;
  }
  if (!state) {
    show('lobby');
    updateCamera();
    return;
  }
  if (state.phase === 'lobby') {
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

// ---- join ----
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
  $('joinBtn').disabled = !chosenColor;
  $('joinBtn').textContent = joined ? 'Save' : 'Join';
}

$('name').value = store.name;
$('joinBtn').onclick = () => {
  unlockAudio();
  store.name = $('name').value.trim() || 'Player';
  store.color = chosenColor;
  $('joinErr').hidden = true;
  if (joined) send({ t: 'color', color: chosenColor });
  joined = true;
  editing = false;
  sendJoin();
  requestWakeLock();
  render();
};
$('scanBtn').onclick = () => {
  scanning = true;
  render();
};
$('scanCancel').onclick = () => {
  scanning = false;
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
  scanning = false;
  render();
};

// ---- lobby ----
function renderLobby() {
  const list = $('lobbyPlayers');
  list.replaceChildren(
    ...state.players.map((p) => {
      const li = document.createElement('li');
      li.className = (p.id === myId ? 'me ' : '') + (p.connected ? '' : 'off');
      li.append(dot(p.color), text(p.name, 'grow'));
      if (p.id === myId) li.append(text('you', 'tag'));
      else if (!p.connected) li.append(text('left', 'tag'));
      return li;
    }),
  );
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
  [...choices.children].forEach((b) => b.classList.toggle('on', Number(b.textContent) === killChoice));

  const ready = state.players.filter((p) => p.connected && p.color).length;
  $('startBtn').disabled = ready < 2;
  $('startHint').textContent =
    ready < 2 ? 'Waiting for at least one more player…' : 'Anyone can start. Spread out first!';
}
$('startBtn').onclick = () => {
  unlockAudio();
  send({ t: 'start', killsToWin: killChoice });
};
$('changeShirt').onclick = () => {
  editing = true;
  chosenColor = store.color;
  render();
};

// ---- over ----
function renderOver() {
  const w = player(state.winner);
  $('winner').replaceChildren(
    ...(w ? [dot(w.color, true), text(`${w.id === myId ? 'You win!' : `${w.name} wins!`}`)] : []),
  );
  $('finalScores').replaceChildren(
    ...[...state.players]
      .sort((a, b) => b.kills - a.kills || a.deaths - b.deaths)
      .map((p) => {
        const li = document.createElement('li');
        if (p.id === myId) li.className = 'me';
        li.append(dot(p.color), text(p.name, 'grow'), text(`${p.kills} / ${p.deaths}`, 'num'));
        return li;
      }),
  );
}
$('lobbyBtn').onclick = () => send({ t: 'lobby' });

// ---- the match ----
let ammo = MAG_SIZE;
let reloading = false;
let lastFire = 0;
let lockedId = null;
let killedBy = null;

function renderPlay() {
  const m = me();
  if (!m) return;
  const hp = Math.max(0, m.hp / state.maxHp);
  $('hpFill').style.width = `${hp * 100}%`;
  $('hpFill').classList.toggle('low', hp <= 0.25);
  $('scores').replaceChildren(
    ...state.players
      .filter((p) => p.connected || p.kills)
      .map((p) => {
        const c = document.createElement('div');
        c.className = 'chip' + (p.id === myId ? ' me' : '') + (p.hp <= 0 ? ' down' : '');
        c.append(dot(p.color), text(p.name), text(String(p.kills), 'num'));
        return c;
      }),
  );
  $('dead').hidden = m.hp > 0;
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
}

function reload() {
  if (reloading || ammo === MAG_SIZE) return;
  reloading = true;
  sfx.reload();
  renderAmmo();
  setTimeout(() => {
    reloading = false;
    ammo = MAG_SIZE;
    renderAmmo();
  }, RELOAD_MS);
}

function fire() {
  const m = me();
  if (!m || m.hp <= 0 || state.phase !== 'playing') return;
  const now = performance.now();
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
  restart($('beam'), 'go');
  restart($('flash'), 'go');
  $('tapHint').hidden = true;
  const target = readAim(); // read the frame at the moment of the shot
  if (target) send({ t: 'hit', target });
  else send({ t: 'shot' });
  if (ammo === 0) setTimeout(reload, 250);
}

$('play').addEventListener('pointerdown', (e) => {
  unlockAudio();
  if (e.target === $('reloadBtn')) return;
  fire();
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
    if (ev.killed) killedBy = ev.by;
    else toast(`Hit by ${by?.name ?? '?'}`, by?.color);
  } else if (ev.by === myId) {
    const hm = $('hitmark');
    hm.classList.toggle('kill', ev.killed);
    restart(hm, 'go');
    if (ev.killed) {
      sfx.kill();
      toast(`You eliminated ${target?.name ?? '?'}!`, target?.color);
    } else sfx.hitConfirm();
  } else if (ev.killed) {
    toast(`${by?.name} eliminated ${target?.name}`);
  }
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

// ---- camera ----
let stream = null;
let streamFor = null; // 'scan:user' | 'scan:environment' | 'play'

async function updateCamera() {
  const want =
    !$('scan').hidden ? `scan:${scanFacing}` : !$('play').hidden ? 'play' : null;
  if (want === streamFor) return;
  stopCamera();
  if (!want) return;
  streamFor = want;
  const facing = want === 'play' ? 'environment' : scanFacing;
  try {
    const s = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } },
    });
    if (streamFor !== want) {
      s.getTracks().forEach((t) => t.stop());
      return;
    }
    stream = s;
    const v = want === 'play' ? $('playVideo') : $('scanVideo');
    v.srcObject = s;
    v.style.transform = facing === 'user' ? 'scaleX(-1)' : '';
    await v.play().catch(() => {});
    $('camErr').hidden = true;
  } catch (err) {
    const msg = !window.isSecureContext
      ? 'The camera needs the https:// address shown by the server.'
      : `No camera: ${err.message || err.name}. Allow camera access and reload.`;
    $('camErr').textContent = msg;
    $('camErr').hidden = want !== 'play';
    if (want !== 'play') $('scanText').textContent = msg;
  }
}

function stopCamera() {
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
  const box = document.querySelector('.scanBox').getBoundingClientRect();
  const data = readBox($('scanVideo'), box.left + box.width / 2, box.top + box.height / 2, box.width);
  return data ? sampleShirt(data) : null;
}

// ---- frame loop: live lock-on, scan preview, death countdown ----
let frame = 0;
function loop() {
  requestAnimationFrame(loop);
  frame++;
  if (!$('play').hidden) {
    if (frame % 2 === 0) {
      const id = readAim();
      if (id !== lockedId) {
        lockedId = id;
        const p = player(id);
        $('crosshair').classList.toggle('locked', !!p);
        $('crosshair').style.setProperty('--c', p ? hsvToCss({ ...p.color, s: Math.max(p.color.s, 0.7), v: 1 }) : '#ffffffcc');
        $('lockName').textContent = p ? p.name : '';
        $('lockName').style.color = p ? hsvToCss({ ...p.color, v: 1 }) : '';
      }
    }
    const m = me();
    if (m && m.hp <= 0) {
      const left = Math.max(0, m.respawnIn - (performance.now() - stateAt));
      $('deadCount').textContent = Math.ceil(left / 1000);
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

// Keep the screen on while playing; the lock is lost whenever the page is hidden.
async function requestWakeLock() {
  try {
    await navigator.wakeLock?.request('screen');
  } catch {
    // not supported or refused: the screen may dim
  }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && joined) requestWakeLock();
});

// ---- start ----
if (store.color && store.id) {
  // Coming back: rejoin straight away.
  joined = true;
  editing = false;
}
connect();
render();
loop();
// Expose for automated tests.
window.__bt = { get state() { return state; }, get myId() { return myId; }, readAim };
