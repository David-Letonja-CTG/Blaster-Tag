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
