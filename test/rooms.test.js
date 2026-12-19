import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LIMITS, Rooms } from '../server/rooms.js';

function setup() {
  let t = 1000;
  let r = 0;
  const seq = [0.1, 0.1, 0.5, 0.9]; // the second open collides with the first code
  const rooms = new Rooms({ now: () => t, random: () => seq[r++ % seq.length] });
  const conn = () => {
    const c = { got: [], send: (m) => c.got.push(m), last: () => c.got.at(-1) };
    return c;
  };
  return { rooms, conn, tick: (ms) => (t += ms) };
}

test('hosting gives a 4-digit code and lists the game without it', () => {
  const { rooms, conn } = setup();
  const ana = conn();
  rooms.open(ana, { id: 'ana', name: 'Ana' });
  assert.match(ana.last().code, /^\d{4}$/);
  assert.deepEqual(rooms.list(), [{ name: 'Ana', players: 1, playing: false, hues: [] }]);
});

test('codes are unique among open games', () => {
  const { rooms, conn } = setup();
  const a = conn();
  const b = conn();
  rooms.open(a, { id: 'a', name: 'A' });
  rooms.open(b, { id: 'b', name: 'B' });
  assert.notEqual(a.last().code, b.last().code);
});

test('the right code joins, and the others hear about it', () => {
  const { rooms, conn } = setup();
  const ana = conn();
  const bor = conn();
  rooms.open(ana, { id: 'ana', name: 'Ana' });
  rooms.enter(bor, { id: 'bor', code: ana.last().code });
  assert.deepEqual(bor.last(), { t: 'entered', code: ana.got[0].code, members: ['ana', 'bor'] });
  assert.deepEqual(ana.last(), { t: 'here', id: 'bor' });
  assert.equal(rooms.list()[0].players, 2);
});

test('a wrong code is refused, and guessing is stopped after 20 tries a minute', () => {
  const { rooms, conn, tick } = setup();
  const ana = conn();
  rooms.open(ana, { id: 'ana', name: 'Ana' });
  const eve = conn();
  for (let i = 0; i < LIMITS.failedTries; i++) {
    rooms.enter(eve, { id: 'eve', code: '0000' }, '1.2.3.4');
    assert.equal(eve.last().reason, 'code');
  }
  rooms.enter(eve, { id: 'eve', code: ana.got[0].code }, '1.2.3.4');
  assert.equal(eve.last().reason, 'busy', 'even the right code waits');
  rooms.enter(conn(), { id: 'cid', code: ana.got[0].code }, '5.6.7.8');
  tick(LIMITS.triesWindowMs);
  rooms.enter(eve, { id: 'eve', code: ana.got[0].code }, '1.2.3.4');
  assert.equal(eve.last().t, 'entered', 'a minute later it works');
});

test('a game holds 8 players', () => {
  const { rooms, conn } = setup();
  const host = conn();
  rooms.open(host, { id: 'p0', name: 'Host' });
  const code = host.last().code;
  for (let i = 1; i < 8; i++) rooms.enter(conn(), { id: `p${i}`, code });
  const ninth = conn();
  rooms.enter(ninth, { id: 'p8', code });
  assert.equal(ninth.last().reason, 'full');
});

test('relayed messages reach one member or all the others, unread', () => {
  const { rooms, conn } = setup();
  const [ana, bor, cid] = [conn(), conn(), conn()];
  rooms.open(ana, { id: 'ana', name: 'Ana' });
  const code = ana.last().code;
  rooms.enter(bor, { id: 'bor', code });
  rooms.enter(cid, { id: 'cid', code });
  rooms.relay(bor, { to: 'ana', msg: { t: 'hit', target: 'cid' } });
  assert.deepEqual(ana.last(), { t: 'from', from: 'bor', msg: { t: 'hit', target: 'cid' } });
  assert.ok(!cid.got.some((m) => m.msg?.t === 'hit'), 'not to the others');
  rooms.relay(ana, { to: '*', msg: { t: 'state' } });
  assert.deepEqual(bor.last(), { t: 'from', from: 'ana', msg: { t: 'state' } });
  assert.deepEqual(cid.last(), { t: 'from', from: 'ana', msg: { t: 'state' } });
  assert.notEqual(ana.last().msg?.t, 'state', 'not back to the sender');
});

test('a closed connection is gone for the others; the game keeps its code', () => {
  const { rooms, conn } = setup();
  const [ana, bor] = [conn(), conn()];
  rooms.open(ana, { id: 'ana', name: 'Ana' });
  const code = ana.last().code;
  rooms.enter(bor, { id: 'bor', code });
  rooms.leave(ana);
  assert.deepEqual(bor.last(), { t: 'gone', id: 'ana' });
  const cid = conn();
  rooms.enter(cid, { id: 'cid', code });
  assert.equal(cid.last().t, 'entered');
});

test('reconnecting as the same player replaces the old connection', () => {
  const { rooms, conn } = setup();
  const [ana, bor, bor2] = [conn(), conn(), conn()];
  rooms.open(ana, { id: 'ana', name: 'Ana' });
  const code = ana.last().code;
  rooms.enter(bor, { id: 'bor', code });
  rooms.enter(bor2, { id: 'bor', code });
  assert.deepEqual(bor.last(), { t: 'replaced' });
  assert.deepEqual(ana.last(), { t: 'here', id: 'bor' });
  rooms.leave(bor); // the old socket closing later must not drop the new one
  assert.equal(rooms.list()[0].players, 2);
  rooms.relay(ana, { to: 'bor', msg: 1 });
  assert.equal(bor2.last().msg, 1);
});

test('an empty game stays open for a minute, then closes', () => {
  const { rooms, conn, tick } = setup();
  const ana = conn();
  rooms.open(ana, { id: 'ana', name: 'Ana' });
  const code = ana.last().code;
  rooms.leave(ana);
  assert.deepEqual(rooms.list(), [], 'not listed while empty');
  tick(30_000);
  rooms.sweep();
  const back = conn();
  rooms.enter(back, { id: 'ana', code });
  assert.equal(back.last().t, 'entered', 'back within the grace');
  rooms.leave(back);
  tick(LIMITS.emptyGraceMs);
  rooms.sweep();
  rooms.enter(conn(), { id: 'ana', code });
  assert.equal(rooms.rooms.size, 0);
});

test("the host's status names the game and says when a match is on", () => {
  const { rooms, conn } = setup();
  const ana = conn();
  rooms.open(ana, { id: 'ana', name: 'Ana' });
  rooms.status(ana, { name: 'Bor', playing: true, hues: [355, 'x', 580, -140, null] });
  assert.deepEqual(rooms.list(), [{ name: 'Bor', players: 1, playing: true, hues: [355, 220, 220] }]);
});

test('bad ids and names are refused or cleaned', () => {
  const { rooms, conn } = setup();
  const x = conn();
  rooms.open(x, { id: '../etc', name: 'X' });
  assert.equal(x.last().reason, 'bad');
  rooms.open(x, { id: 'x', name: '\u0007' + 'y'.repeat(50) });
  assert.equal(rooms.list()[0].name, 'y'.repeat(LIMITS.nameLength));
});
