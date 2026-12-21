import { PRESETS, aimAt, hsvToCss, sameColour, sampleShirt, tooSimilar } from './color.js';
import { sfx, unlockAudio } from './sound.js';
import { Room } from './net/room.js';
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
const GAMES_EVERY_MS = 5000; // the open games list refreshes this often on the start screen
const OFFLINE = "Can't reach the game's server. Matches need internet; target practice works without it.";
const FAILS = {
  code: 'No game has that code. Check it with the host.',
  full: 'That game is full (8 players).',
  busy: 'Too many wrong codes. Wait a minute, then try again.',
  'server-full': 'The server is full right now. Try again in a minute.',
  offline: OFFLINE,
  lost: 'Lost the game: nobody is hosting it any more.',
  colour: 'Someone in that game already wears your shirt colour. Each colour plays once per game: go Back to change your shirt.',
  bad: 'Something went wrong. Try again.',
};

const DEBUG = new URLSearchParams(location.search).has('debug');
const $ = (id) => document.getElementById(id);
const screens = ['join', 'online', 'scan', 'lobby', 'play', 'over', 'drill'];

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
 * Screens that are not the match's own: 'join' (name and shirt) | 'online' (host or join) |
 * 'shirt' | 'practice' | 'drill' (practice results), or null to follow the match (lobby, play,
 * over; the online screen while joining).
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
      if (snap.phase !== 'playing' && wasPlaying) setZoom(1); // each match starts at 1×
      // Everyone else left and didn't come back in time (spec: match, Players leaving).
      if (wasPlaying && snap.phase === 'lobby' && snap.stopped)
        notice('Not enough players left: the match stopped', true);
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
    onCode(code) {
      gameCode = code;
      render();
    },
    onJoined() {
      ui = null;
      render();
    },
    onFail(reason) {
      // A wrong code keeps the code box open for another try.
      if (reason === 'code' || reason === 'busy') askCode();
      leaveRoom(FAILS[reason] ?? FAILS.bad);
    },
    onConnection(up) {
      if (!up) notice('Connection lost — reconnecting…', true);
      else if (state) notice('Back online');
    },
  });
  return room;
}
let wasPlaying = false;

function leaveRoom(error) {
  room?.leave();
  room = null;
  state = null;
  gameCode = null;
  ui = 'online';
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
  } else if (ui === 'shirt') show('scan');
  else if (ui === 'join' || editing) {
    show('join');
    renderJoin();
  } else if (ui === 'online' || !room || !state) {
    show('online');
    renderOnline();
  }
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
  // Changing shirt in a game: colours other players wear are not on offer.
  const wornBy = (c) =>
    editing && state ? state.players.find((o) => o.id !== myId && sameColour(o.color, c)) : null;
  [...sw.children].forEach((b, i) => {
    const owner = wornBy(PRESETS[i]);
    b.classList.toggle('on', !!chosenColor && chosenColor.name === PRESETS[i].name);
    b.classList.toggle('taken', !!owner);
    b.disabled = !!owner;
    b.textContent = owner ? `${PRESETS[i].name} · ${owner.name}` : PRESETS[i].name;
  });
  const clash = wornBy(chosenColor);
  $('chosenDot').style.background = chosenColor ? hsvToCss(chosenColor) : '#333';
  $('chosenText').textContent = chosenColor
    ? chosenColor.name
      ? `${chosenColor.name} shirt`
      : 'Scanned shirt colour'
    : 'Pick or scan your shirt colour';
  $('onlineBtn').hidden = editing;
  $('practiceBtn').hidden = editing;
  $('saveBtn').hidden = !editing;
  $('inviteNote').hidden = editing || !$('inviteNote').textContent;
  $('onlineBtn').disabled = !chosenColor;
  $('saveBtn').disabled = !chosenColor || !!clash;
  if (clash) $('chosenText').textContent = `${clash.name} already wears this colour`;
}

// ---- online: host or join ----
function renderOnline() {
  $('onlineDot').style.background = chosenColor ? hsvToCss(chosenColor) : '#333';
  $('onlineMe').textContent = `Playing as ${store.name || 'Player'}`;
  const joining = !!room && !state;
  $('hostBtn').disabled = joining;
  $('joinBtn').disabled = joining || !/^\d{4}$/.test($('codeInput').value);
  $('joinBtn').textContent = joining ? 'Joining…' : 'Join';
  if (!room) pollGames();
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
$('onlineBtn').onclick = () => {
  store.name = $('name').value.trim() || 'Player';
  store.color = chosenColor;
  $('inviteNote').textContent = '';
  ui = 'online';
  render();
};
$('onlineBack').onclick = () => {
  $('joinErr').hidden = true;
  ui = 'join';
  render();
};
$('hostBtn').onclick = () => {
  saveProfile();
  newRoom().host();
  ui = null;
  render();
};
$('joinBtn').onclick = () => joinWith($('codeInput').value);
$('codeInput').oninput = () => {
  $('codeInput').value = $('codeInput').value.replace(/\D/g, '').slice(0, 4);
  renderOnline();
};
$('codeInput').onkeydown = (e) => {
  if (e.key === 'Enter' && !$('joinBtn').disabled) $('joinBtn').click();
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

// ---- open games and codes (spec: phone-hosting) ----
let gameCode = null;
let gamesTimer = 0;

function joinWith(code) {
  if (!/^\d{4}$/.test(code) || !chosenColor) return;
  saveProfile();
  $('codeField').classList.remove('ask');
  newRoom().join(code);
  ui = null;
  render();
}

/** Puts the cursor in the code box, e.g. after tapping a game on the list. */
function askCode(name) {
  $('codeLabel').textContent = name ? `${name}'s game: enter its code` : 'Have a code?';
  $('codeField').classList.toggle('ask', !!name);
  $('codeInput').focus();
}

/** Refreshes the open games list while the start screen shows (not hosting or joining). */
function pollGames() {
  if (gamesTimer) return;
  const poll = async () => {
    gamesTimer = 0;
    if (ui !== 'online' || room || document.hidden) {
      if (ui === 'online' && !room) gamesTimer = setTimeout(poll, GAMES_EVERY_MS);
      return;
    }
    try {
      const res = await fetch('api/lobbies', { cache: 'no-store' });
      if (!res.ok) throw new Error(String(res.status));
      renderGames((await res.json()).lobbies);
    } catch {
      renderGames(null);
    }
    if (ui === 'online' && !room) gamesTimer = setTimeout(poll, GAMES_EVERY_MS);
  };
  gamesTimer = setTimeout(poll, 0);
}

function renderGames(games) {
  const list = $('games');
  if (!games) {
    list.replaceChildren();
    $('gamesNote').textContent = OFFLINE;
    return;
  }
  list.replaceChildren(
    ...games.map((g) => {
      const li = document.createElement('li');
      // Each colour plays once per game: a game where my shirt's colour is worn can't be joined.
      const taken = (g.hues ?? []).some((h) => sameColour({ h }, chosenColor));
      li.classList.toggle('taken', taken);
      li.append(
        text(`${g.name}'s game`, 'grow'),
        ...(g.playing ? [text('MATCH ON', 'live')] : []),
        text(
          taken ? 'your colour is taken' : `${g.players} ${g.players === 1 ? 'player' : 'players'}`,
          'meta',
        ),
      );
      li.onclick = () => {
        $('joinErr').hidden = !taken;
        if (taken)
          $('joinErr').textContent = `Someone in ${g.name}'s game already wears your shirt colour.`;
        else askCode(g.name);
      };
      return li;
    }),
  );
  $('gamesNote').textContent = games.length
    ? 'Tap a game, then type the code its host gives you.'
    : 'No games yet. Host one and give your friends the code!';
}

/** A link that opens the game and joins with the code (spec: phone-hosting, Sharing a game). */
async function shareGame() {
  if (!gameCode) return;
  const url = new URL(location.pathname, location.origin);
  url.searchParams.set('join', gameCode);
  const host = player(state?.host)?.name;
  const textMsg = `Join ${host ? `${host}'s` : 'my'} Blaster Tag game: code ${gameCode}`;
  try {
    if (navigator.share) await navigator.share({ title: 'Blaster Tag', text: textMsg, url: url.href });
    else {
      await navigator.clipboard.writeText(`${textMsg}\n${url.href}`);
      notice('Link copied');
    }
  } catch (e) {
    if (e?.name !== 'AbortError') notice(`Code ${gameCode}: share it by hand`);
  }
}
$('shareBtn').onclick = shareGame;
$('shareBtn2').onclick = shareGame;

// A shared link: ?join=4821 fills the code, and joins at once for a player who is ready.
{
  const params = new URLSearchParams(location.search);
  const code = params.get('join');
  if (code && /^\d{4}$/.test(code)) {
    $('codeInput').value = code;
    params.delete('join');
    const rest = params.toString();
    history.replaceState(null, '', location.pathname + (rest ? `?${rest}` : ''));
    if (store.name && store.color) setTimeout(() => joinWith(code), 0);
    else $('inviteNote').textContent = `Invited to game ${code}: pick your name and shirt, then tap Online play.`;
  }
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
  $('lobbyCode').textContent = gameCode ?? '····';
  $('hostLine').textContent = hosting
    ? 'You are hosting. Give out the code or share it. Keep the game open; if your phone leaves, another phone takes over.'
    : `Hosted by ${player(state.host)?.name ?? '…'}. Anyone can share the code.`;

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
  $('overCode').textContent = gameCode ? `· ${gameCode}` : '';
}
$('lobbyBtn').onclick = () => room.send({ t: 'lobby' });

// ---- the match ----
let ammo = MAG_SIZE;
let reloading = false;
let lastFire = 0;

// ---- zoom (spec: aiming, Zoom) ----
// Digital: the match video is scaled around the screen's centre. readBox maps the crosshair
// through the video's box on screen, so lock-on and shots read the magnified picture as is.
const ZOOM_STEPS = [1, 2, 4];
let zoom = 1;
function setZoom(z) {
  zoom = z;
  $('play').style.setProperty('--zoom', String(z));
  $('play').classList.toggle('zoomed', z > 1);
  $('zoomStep').textContent = `${z}×`;
}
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
  if (!state.stopsIn) {
    $('goal').textContent = `First to ${state.killsToWin}`;
    $('goal').classList.remove('hurry');
  }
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
  if (e.target === $('reloadBtn') || e.target === $('zoomBtn')) return;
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
$('zoomBtn').addEventListener('pointerdown', (e) => {
  e.stopPropagation(); // not a shot
  unlockAudio();
  setZoom(ZOOM_STEPS[(ZOOM_STEPS.indexOf(zoom) + 1) % ZOOM_STEPS.length]);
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

/** Which camera the current screen needs: [key, facing, video] or null. */
function cameraWanted() {
  if (ui === 'shirt') return [`shirt:${scanFacing}`, scanFacing, $('scanVideo')];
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
  (async () => {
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
    } catch (err) {
      const msg = !window.isSecureContext
        ? 'The camera needs an https:// page.'
        : `No camera: ${err.message || err.name}. Allow camera access and reload.`;
      $('camErr').textContent = msg;
      $('camErr').hidden = key !== 'play';
      $('scanText').textContent = msg;
    }
  })();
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
  setZoom(1);
  ui = 'practice';
  render();
}

function quitPractice() {
  drill = null;
  setZoom(1);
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
  setZoom(1);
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
  return ($('crosshair').getBoundingClientRect().width / 2) * (VIEW_FOV / innerHeight / zoom);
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
  const degPerPx = VIEW_FOV / innerHeight / zoom; // zoomed, the room is magnified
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
    el.style.transform = `translate(${x}px, ${y}px) scale(${zoom})`;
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
    // Alone in the match: count down to its stop, in place of the goal.
    if (frame % 6 === 0) {
      const left = state?.stopsIn ? state.stopsIn - (performance.now() - stateAt) : 0;
      const text = `Everyone else left · stopping in ${Math.ceil(Math.max(0, left) / 1000)} s`;
      if (state?.stopsIn) {
        $('goal').textContent = text;
        $('goal').classList.add('hurry');
      }
      // The eliminated overlay covers the goal line: say it there too.
      $('deadAlone').hidden = !state?.stopsIn;
      if (state?.stopsIn) $('deadAlone').textContent = text;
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
  // For the automated tests: the match state, the game's code, the compass and practice.
  window.__bt = {
    get state() {
      return state;
    },
    get room() {
      return room;
    },
    myId,
    readAim,
    code: () => gameCode,
    setHeading: (h) => setHeadingForTest(h),
    get drill() {
      return drill;
    },
    setView: (v) => (testView = v),
    finishPractice: () => drill?.finish(performance.now()),
    // Makes the first drone fire on the next frame, as if it had charged.
    get zoom() {
      return zoom;
    },
    droneFires: () => {
      drill.charging = { droneId: drill.drones[0].id, firesAt: performance.now() };
    },
  };
}
