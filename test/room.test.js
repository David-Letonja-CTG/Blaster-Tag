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

test("the host passes the shooter's heading on with the hit, and nothing else changes", async () => {
  const { Room } = await import('../public/js/net/room.js');
  const { RULES } = await import('../public/js/game.js');
  const events = [];
  const room = new Room({
    id: 'host',
    profile: () => ({ name: 'Ana', color: { h: 0, s: 0.8, v: 0.8 } }),
    onState: () => {},
    onEvent: (ev) => events.push(ev),
    onHostChange: () => {},
  });
  try {
    room.host();
    // A joined player's link, as the room sees it.
    const sent = [];
    const bor = { peerId: null, open: true, send: (m) => sent.push(m), close() {} };
    room.handlers.onMessage({ t: 'hello', id: 'bor', name: 'Bor', color: { h: 220, s: 0.8, v: 0.6 } }, bor);
    assert.equal(sent[0].t, 'welcome');
    room.send({ t: 'start', killsToWin: 5 });
    await new Promise((r) => setTimeout(r, RULES.protectMs + 50));

    room.handlers.onMessage({ t: 'hit', target: 'host', dir: 450 }, bor);
    const hit = events.find((e) => e.t === 'hit');
    assert.equal(hit.dir, 90, 'wrapped to 0–360');
    assert.equal(hit.damage, RULES.damage);
    assert.equal(hit.hp, RULES.maxHp - RULES.damage);
    assert.ok(sent.some((m) => m.t === 'hit' && m.dir === 90), 'everyone gets it');

    await new Promise((r) => setTimeout(r, RULES.minHitGapMs + 10));
    room.handlers.onMessage({ t: 'hit', target: 'host', dir: 'north' }, bor);
    assert.equal(events.filter((e) => e.t === 'hit')[1].dir, null, 'no usable heading: none');
  } finally {
    room.leave();
  }
});
