import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chooseHost } from '../public/js/net/room.js';

const players = [
  { id: 'host', seat: 0, connected: true },
  { id: 'ana', seat: 1, connected: true },
  { id: 'bor', seat: 2, connected: true },
  { id: 'cid', seat: 3, connected: true },
];

test('the earliest remaining player takes over', () => {
  const linked = () => true;
  assert.equal(chooseHost(players, { gone: 'host', me: 'bor', linked }), 'ana');
  assert.equal(chooseHost(players, { gone: 'host', me: 'ana', linked }), 'ana');
});

test('players this phone cannot reach, or who had left, are passed over', () => {
  const linked = (id) => id !== 'ana';
  assert.equal(chooseHost(players, { gone: 'host', me: 'cid', linked }), 'bor');
  const left = players.map((p) => (p.id === 'ana' ? { ...p, connected: false } : p));
  assert.equal(chooseHost(left, { gone: 'host', me: 'cid', linked: () => true }), 'bor');
});

test('alone, a phone hosts itself, even if the last state counted it as left', () => {
  const lonely = [
    { id: 'host', seat: 0, connected: true },
    { id: 'ana', seat: 1, connected: false },
  ];
  assert.equal(chooseHost(lonely, { gone: 'host', me: 'ana', linked: () => false }), 'ana');
  assert.equal(chooseHost([], { gone: 'host', me: 'zed', linked: () => false }), 'zed');
});

// Phones in one process: each Room's socket talks to the real server registry in memory.
async function network() {
  const { Rooms } = await import('../server/rooms.js');
  const { Room } = await import('../public/js/net/room.js');
  const rooms = new Rooms();
  const sockets = new Set();
  const connect = () => {
    const ws = { onopen: null, onmessage: null, onclose: null, onerror: null };
    const conn = { send: (m) => setImmediate(() => ws.open && ws.onmessage?.({ data: JSON.stringify(m) })) };
    ws.open = false;
    ws.send = (data) => {
      const m = JSON.parse(data);
      if (m.t === 'open') rooms.open(conn, m);
      else if (m.t === 'enter') rooms.enter(conn, m, 'test');
      else if (m.t === 'to') rooms.relay(conn, m);
      else if (m.t === 'status') rooms.status(conn, m);
      else if (m.t === 'leave') rooms.leave(conn);
    };
    ws.close = () => {
      if (!ws.open) return;
      ws.open = false;
      sockets.delete(ws);
      rooms.leave(conn);
      setImmediate(() => ws.onclose?.());
    };
    sockets.add(ws);
    setImmediate(() => {
      ws.open = true;
      ws.onopen?.();
    });
    return ws;
  };
  const phones = [];
  const phone = (id, name, h) => {
    const p = { id, events: [], hosts: [], fails: [], code: null, state: null };
    p.room = new Room({
      id,
      profile: () => ({ name, color: { h, s: 0.8, v: 0.7 } }),
      onState: (s) => (p.state = s),
      onEvent: (e) => p.events.push(e),
      onHostChange: (host) => p.hosts.push(host),
      onCode: (c) => (p.code = c),
      onFail: (r) => p.fails.push(r),
      relay: { url: 'test', connect },
    });
    p.socket = () => p.room.net.ws;
    phones.push(p);
    return p;
  };
  const until = async (fn, ms = 3000) => {
    for (const t = Date.now(); !fn(); ) {
      if (Date.now() - t > ms) throw new Error('timed out: ' + fn);
      await new Promise((r) => setTimeout(r, 10));
    }
  };
  const done = () => phones.forEach((p) => p.room.leave());
  return { rooms, phone, until, done };
}

test('host, join with the code, and every phone has the same lobby', async () => {
  const { rooms, phone, until, done } = await network();
  try {
    const ana = phone('ana', 'Ana', 0);
    ana.room.host();
    await until(() => ana.code);
    assert.deepEqual(rooms.list(), [{ name: 'Ana', players: 1, playing: false, hues: [0] }]);
    const bor = phone('bor', 'Bor', 220);
    bor.room.join(ana.code);
    await until(() => bor.state?.players.length === 2);
    assert.equal(bor.room.hostId, 'ana');
    assert.equal(ana.state.players.length, 2);
    const wrong = phone('eve', 'Eve', 120);
    wrong.room.join('0000');
    await until(() => wrong.fails.length);
    assert.equal(wrong.fails[0], 'code');
    await until(() => rooms.list()[0].hues.length === 2);
    assert.deepEqual(rooms.list()[0].hues, [0, 220], 'the list shows the colours worn');
    const red = phone('ron', 'Ron', 8); // a red close to Ana's
    red.room.join(ana.code);
    await until(() => red.fails.length);
    assert.equal(red.fails[0], 'colour', 'a colour worn in the game is refused');
    assert.equal(ana.state.players.length, 2);
  } finally {
    done();
  }
});

test("the host passes the shooter's heading on with the hit", async () => {
  const { RULES } = await import('../public/js/game.js');
  const { phone, until, done } = await network();
  try {
    const ana = phone('ana', 'Ana', 0);
    ana.room.host();
    await until(() => ana.code);
    const bor = phone('bor', 'Bor', 220);
    bor.room.join(ana.code);
    await until(() => bor.state?.players.length === 2);
    bor.room.send({ t: 'start', killsToWin: 5 });
    await until(() => ana.state.phase === 'playing');
    await new Promise((r) => setTimeout(r, RULES.protectMs + 50));
    bor.room.send({ t: 'hit', target: 'ana', dir: 450 });
    await until(() => ana.events.some((e) => e.t === 'hit'));
    const hit = ana.events.find((e) => e.t === 'hit');
    assert.equal(hit.dir, 90, 'wrapped to 0–360');
    assert.equal(hit.hp, RULES.maxHp - RULES.damage);
    await until(() => bor.events.some((e) => e.t === 'hit' && e.dir === 90));
  } finally {
    done();
  }
});

test('the host leaving: the earliest player takes over at once, with the same code and scores', async () => {
  const { rooms, phone, until, done } = await network();
  try {
    const ana = phone('ana', 'Ana', 0);
    ana.room.host();
    await until(() => ana.code);
    const bor = phone('bor', 'Bor', 220);
    const cid = phone('cid', 'Cid', 120);
    bor.room.join(ana.code);
    await until(() => bor.state?.players.length === 2);
    cid.room.join(ana.code);
    await until(() => cid.state?.players.length === 3 && bor.state.players.length === 3);
    bor.room.send({ t: 'start', killsToWin: 5 });
    await until(() => cid.state.phase === 'playing');
    ana.socket().close(); // the host's phone dies
    await until(() => bor.room.isHost && cid.room.hostId === 'bor', 1000);
    await until(() => cid.state.host === 'bor');
    assert.equal(cid.state.phase, 'playing');
    assert.equal(cid.state.players.find((p) => p.id === 'ana').connected, false);
    assert.equal(bor.code, ana.code, 'the game keeps its code');
    assert.equal(rooms.list()[0].players, 2);
  } finally {
    done();
  }
});

test('a dropped player reconnects by itself as the same player', async () => {
  const { phone, until, done } = await network();
  try {
    const ana = phone('ana', 'Ana', 0);
    ana.room.host();
    await until(() => ana.code);
    const bor = phone('bor', 'Bor', 220);
    bor.room.join(ana.code);
    await until(() => bor.state?.players.length === 2);
    const old = bor.socket();
    old.close(); // the network drops: the server sees the socket close, and so does the phone
    await until(() => ana.state.players.find((p) => p.id === 'bor').connected === false);
    await until(() => bor.socket() !== old && ana.state.players.find((p) => p.id === 'bor').connected);
    assert.equal(ana.state.players.length, 2, 'still two players, not three');
  } finally {
    done();
  }
});
