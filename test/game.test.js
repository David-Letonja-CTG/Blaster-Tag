import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, MAX_PLAYERS, RULES } from '../public/js/game.js';
import { PRESETS } from '../public/js/color.js';

const RED = { h: 0, s: 0.8, v: 0.8 };
const BLUE = { h: 220, s: 0.8, v: 0.6 };

function twoPlayers() {
  const g = new Game();
  g.join('aaaaaaaa', 'Ana', RED, 0);
  g.join('bbbbbbbb', 'Bor', BLUE, 0);
  return g;
}

test('a match needs two players with colours', () => {
  const g = new Game();
  g.join('aaaaaaaa', 'Ana', RED, 0);
  assert.equal(g.start(5, 0), false);
  g.join('bbbbbbbb', 'Bor', BLUE, 0);
  assert.equal(g.start(3, 0), true);
  assert.equal(g.killsToWin, 3);
});

test('hits are refused before the start, during spawn protection and too fast', () => {
  const g = twoPlayers();
  assert.equal(g.hit('aaaaaaaa', 'bbbbbbbb', 0), null, 'lobby');
  g.start(5, 0);
  assert.equal(g.hit('aaaaaaaa', 'bbbbbbbb', 100), null, 'protected');
  const t = RULES.protectMs;
  assert.equal(g.hit('aaaaaaaa', 'bbbbbbbb', t).hp, 75);
  assert.equal(g.hit('aaaaaaaa', 'bbbbbbbb', t + 10), null, 'too fast');
  assert.equal(g.hit('aaaaaaaa', 'aaaaaaaa', t + 1000), null, 'self');
});

test('four hits eliminate, the target respawns, and the kill limit ends the match', () => {
  const g = twoPlayers();
  g.start(3, 0);
  let now = RULES.protectMs;
  let ev;
  for (let kill = 1; kill <= 3; kill++) {
    for (let i = 0; i < 4; i++) {
      ev = g.hit('aaaaaaaa', 'bbbbbbbb', now);
      now += 300;
    }
    assert.equal(ev.killed, true);
    if (kill < 3) {
      assert.equal(g.hit('aaaaaaaa', 'bbbbbbbb', now), null, 'dead players take no hits');
      assert.equal(g.tick(now + RULES.respawnMs), true);
      now += RULES.respawnMs + RULES.protectMs;
      assert.equal(g.players.get('bbbbbbbb').hp, RULES.maxHp);
    }
  }
  assert.equal(g.phase, 'over');
  assert.equal(g.winner, 'aaaaaaaa');
  assert.equal(g.snapshot(now).players.find((p) => p.id === 'bbbbbbbb').deaths, 3);
  assert.equal(g.toLobby(), true);
  assert.equal(g.phase, 'lobby');
});

test('names and colours from the network are cleaned', () => {
  const g = new Game();
  g.join('cccccccc', '<b>a very very long name indeed</b>', { h: 400, s: 3, v: -1 }, 0);
  const p = g.players.get('cccccccc');
  assert.equal(p.name, 'ba very very lon');
  assert.deepEqual(p.color, { h: 40, s: 1, v: 0 });
  g.join('dddddddd', '', 'red', 0);
  assert.equal(g.players.get('dddddddd').name, 'Player');
  assert.equal(g.players.get('dddddddd').color, null);
});

test('a player who leaves the lobby is dropped after a while', () => {
  const g = twoPlayers();
  g.disconnect('bbbbbbbb', 1000);
  assert.equal(g.tick(1000 + RULES.lobbyDropMs - 1), false);
  assert.equal(g.tick(1000 + RULES.lobbyDropMs), true);
  assert.equal(g.players.has('bbbbbbbb'), false);
});

test('seats follow join order and survive a rejoin; the game holds at most 8', () => {
  const g = twoPlayers();
  g.disconnect('aaaaaaaa', 0);
  g.join('aaaaaaaa', 'Ana', RED, 10);
  assert.equal(g.players.get('aaaaaaaa').seat, 0);
  assert.equal(g.players.get('bbbbbbbb').seat, 1);
  // Every preset is a colour of its own, so a game of eight can wear all of them.
  const free = PRESETS.filter((p) => !['Red', 'Blue'].includes(p.name));
  for (let i = 2; i < MAX_PLAYERS; i++) assert.equal(g.join(`player-${i}`, 'P', free[i - 2], 0), true);
  assert.equal(g.join('one-too-many', 'P', { h: 100, s: 0.8, v: 0.8 }, 0), 'full');
});

test('a new host restores the match from a snapshot with its own clock', () => {
  const g = twoPlayers();
  g.join('cccccccc', 'Cid', { h: 120, s: 0.7, v: 0.6 }, 0);
  g.start(5, 1000);
  let now = 1000 + RULES.protectMs;
  for (let i = 0; i < 4; i++) g.hit('aaaaaaaa', 'bbbbbbbb', (now += 300));
  g.hit('cccccccc', 'aaaaaaaa', (now += 300));
  const snap = JSON.parse(JSON.stringify(g.snapshot(now)));

  // The new host's clock is unrelated to the old host's.
  const later = 5_000_000;
  const r = Game.restore(snap, later);
  assert.equal(r.phase, 'playing');
  assert.equal(r.killsToWin, 5);
  assert.equal(r.players.get('aaaaaaaa').kills, 1);
  assert.equal(r.players.get('aaaaaaaa').hp, 75);
  assert.equal(r.players.get('bbbbbbbb').hp, 0);
  const left = snap.players.find((p) => p.id === 'bbbbbbbb').respawnIn;
  assert.ok(left > 0);
  assert.equal(r.tick(later + left - 1), false, 'not yet');
  assert.equal(r.tick(later + left), true, 'respawns on time');
  assert.equal(r.join('dddddddd', 'Dan', { h: 55, s: 0.8, v: 0.9 }, later), true);
  assert.equal(r.players.get('dddddddd').seat, 3, 'new seats continue after the restored ones');
});

test('a match of two stops when one player leaves and does not come back', () => {
  const g = twoPlayers();
  g.start(5, 0);
  g.hit('aaaaaaaa', 'bbbbbbbb', RULES.protectMs);
  g.disconnect('bbbbbbbb', 5000);
  assert.equal(g.tick(5000), true, 'the countdown starts');
  assert.equal(g.snapshot(5000).stopsIn, RULES.aloneStopMs);
  g.tick(5000 + RULES.aloneStopMs - 1);
  assert.equal(g.phase, 'playing', 'still playing during the wait');
  assert.equal(g.tick(5000 + RULES.aloneStopMs), true);
  assert.equal(g.phase, 'lobby');
  const snap = g.snapshot(5000 + RULES.aloneStopMs);
  assert.equal(snap.stopped, true, 'the phones can say why');
  assert.equal(snap.stopsIn, 0);
  assert.ok(snap.players.every((p) => p.hp === RULES.maxHp));
  g.join('bbbbbbbb', 'Bor', BLUE, 20000);
  assert.equal(g.start(5, 20000), true, 'a new match can start once someone joins');
  assert.equal(g.snapshot(20000).stopped, false);
});

test('a player who comes back within the wait keeps the match going', () => {
  const g = twoPlayers();
  g.start(5, 0);
  g.hit('aaaaaaaa', 'bbbbbbbb', RULES.protectMs);
  g.disconnect('bbbbbbbb', 5000);
  g.tick(5000);
  g.join('bbbbbbbb', 'Bor', BLUE, 9000);
  g.tick(9000);
  assert.equal(g.snapshot(9000).stopsIn, 0, 'the countdown is gone');
  g.tick(5000 + RULES.aloneStopMs + 1);
  assert.equal(g.phase, 'playing');
  assert.equal(g.players.get('bbbbbbbb').hp, 75, 'health and scores kept');
});

test('a match of three goes on when one player leaves', () => {
  const g = twoPlayers();
  g.join('cccccccc', 'Cid', { h: 120, s: 0.8, v: 0.6 }, 0);
  g.start(5, 0);
  g.disconnect('cccccccc', 5000);
  g.tick(5000);
  assert.equal(g.snapshot(5000).stopsIn, 0, 'no countdown with two left');
  g.tick(60000);
  assert.equal(g.phase, 'playing');
  assert.ok(g.hit('aaaaaaaa', 'bbbbbbbb', 60000), 'the two still play');
});

test('a new host restores a match of one and stops it after the wait', () => {
  const g = twoPlayers();
  g.start(5, 0);
  const snap = g.snapshot(1000);
  const h = Game.restore(snap, 50000);
  h.disconnect('aaaaaaaa', 50000); // the old host is gone
  h.tick(50000);
  assert.equal(h.phase, 'playing');
  h.tick(50000 + RULES.aloneStopMs);
  assert.equal(h.phase, 'lobby');
});

test('each shirt colour plays once per game', () => {
  const g = twoPlayers();
  assert.equal(g.join('cccccccc', 'Cid', { h: 5, s: 0.9, v: 0.7 }, 0), 'colour', "a scanned red next to Ana's");
  assert.equal(g.players.has('cccccccc'), false, 'and Cid is not in the game');
  assert.equal(g.join('cccccccc', 'Cid', PRESETS.find((p) => p.name === 'Orange'), 0), true, 'orange is its own colour');
  assert.equal(g.join('aaaaaaaa', 'Ana', RED, 0), true, 'a returning player keeps their own colour');
  assert.equal(g.join('bbbbbbbb', 'Bor', RED, 0), 'colour', "Bor can't change to Ana's red");
  assert.equal(g.players.get('bbbbbbbb').color.h, BLUE.h, 'and keeps his blue');
  g.disconnect('aaaaaaaa', 0);
  assert.equal(g.join('dddddddd', 'Dan', RED, 0), 'colour', 'a player who left may come back: their colour stays theirs');
});
