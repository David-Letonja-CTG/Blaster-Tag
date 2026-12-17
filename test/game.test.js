import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, RULES } from '../src/game.js';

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
