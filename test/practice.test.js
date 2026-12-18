import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DRILL, Drill, angleBetween, wrap180 } from '../public/js/practice.js';

/** A repeatable random source. */
function seeded(seed = 1) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

test('wrap-around angles', () => {
  assert.equal(wrap180(350), -10);
  assert.equal(wrap180(-190), 170);
  assert.equal(wrap180(180), 180);
  assert.equal(angleBetween({ yaw: 355, pitch: 0 }, { yaw: 5, pitch: 0 }), 10);
});

test('three drones at the start; with sensors the first is in front, and they keep apart', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const d = new Drill({ now: 0, wide: true, startYaw: 100, random: seeded(seed) });
    assert.equal(d.drones.length, DRILL.alive);
    assert.ok(Math.abs(wrap180(d.drones[0].yaw - 100)) <= 15, `seed ${seed}: first in front`);
    const at = d.dronesAt(0);
    for (let i = 0; i < at.length; i++)
      for (let j = i + 1; j < at.length; j++)
        assert.ok(angleBetween(at[i], at[j]) >= 25, `seed ${seed}: apart`);
  }
});

test('without sensors the drones stay on the screen', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const d = new Drill({ now: 0, wide: false, random: seeded(seed) });
    for (let t = 0; t < 60000; t += 997)
      for (const p of d.dronesAt(t)) {
        assert.ok(Math.abs(wrap180(p.yaw)) <= 18, `seed ${seed}: yaw ${p.yaw}`);
        assert.ok(Math.abs(p.pitch) <= 23, `seed ${seed}: pitch ${p.pitch}`);
      }
  }
});

test('a shot inside the circle hits, outside misses; four hits destroy and score', () => {
  const d = new Drill({ now: 0, wide: false, random: seeded(3) });
  const target = d.dronesAt(0)[0];
  const id = target.drone.id;
  const away = { yaw: target.yaw + 40, pitch: target.pitch };
  assert.equal(d.shoot(away, 5, 0), null, 'miss');
  for (let i = 1; i <= 4; i++) {
    const at = d.dronesAt(i * 300).find((p) => p.drone.id === id);
    const hit = d.shoot({ yaw: at.yaw + 2, pitch: at.pitch - 1 }, 5, i * 300);
    assert.equal(hit?.drone.id, id, `hit ${i}`);
    assert.equal(hit.damage, DRILL.damage);
    assert.equal(hit.killed, i === 4);
  }
  assert.equal(d.score, 1);
  assert.equal(d.drones.length, DRILL.alive - 1, 'gone until replaced');
  assert.equal(d.shots, 5);
  assert.equal(d.hits, 4);
  assert.equal(d.accuracy, 0.8);
  d.tick(1200 + DRILL.replaceMs - 1);
  assert.equal(d.drones.length, DRILL.alive - 1);
  d.tick(1200 + DRILL.replaceMs);
  assert.equal(d.drones.length, DRILL.alive, 'replaced');
});

test('a hit across north (0°/360°)', () => {
  const d = new Drill({ now: 0, wide: true, startYaw: 0, random: seeded(7) });
  d.drones = [{ id: 99, hp: DRILL.hp, bornAt: 0, phase: 0, yaw: 358, pitch: 0 }];
  const at = d.dronesAt(0)[0];
  assert.equal(d.shoot({ yaw: wrap180(at.yaw) + 360 + 4, pitch: at.pitch }, 5, 0)?.drone.id, 99);
});

test('after time is up nothing counts', () => {
  const d = new Drill({ now: 1000, wide: false, random: seeded(2) });
  const p = d.dronesAt(1000 + DRILL.durationMs)[0];
  assert.equal(d.running(1000 + DRILL.durationMs), false);
  assert.equal(d.shoot(p, 5, 1000 + DRILL.durationMs), null);
  assert.equal(d.shots, 0);
  d.finish(0);
  assert.equal(d.timeLeft(500), 0);
});

/** Runs the round's clock from `from` to `to` in 50 ms steps, collecting events. */
function run(d, from, to) {
  const events = [];
  for (let t = from; t <= to; t += 50) events.push(...d.tick(t).map((e) => ({ ...e, at: t })));
  return events;
}

test('drones fire back: not before 3 s, a 1.2 s charge, then a player-sized hit', () => {
  const d = new Drill({ now: 0, wide: false, random: seeded(4) });
  assert.equal(run(d, 0, DRILL.graceMs - 50).length, 0, 'grace');
  const events = run(d, DRILL.graceMs, DRILL.graceMs + DRILL.chargeMs + 50);
  const charge = events.find((e) => e.t === 'charge');
  const shot = events.find((e) => e.t === 'shot');
  assert.ok(charge, 'a charge');
  assert.equal(shot.at - charge.at, DRILL.chargeMs);
  assert.equal(shot.drone.id, charge.drone.id);
  assert.equal(shot.damage, DRILL.damage);
  assert.equal(d.hp, DRILL.playerHp - DRILL.damage);
  const next = run(d, shot.at + 50, shot.at + DRILL.attackGapMs[0] - 50);
  assert.equal(next.filter((e) => e.t === 'charge').length, 0, 'a gap before the next');
});

test('destroying the charging drone stops its shot', () => {
  const d = new Drill({ now: 0, wide: false, random: seeded(5) });
  const charge = run(d, 0, DRILL.graceMs + 100).find((e) => e.t === 'charge');
  const id = charge.drone.id;
  let hit;
  for (let i = 0; i < 4; i++) {
    const at = d.dronesAt(charge.at + i * 50).find((p) => p.drone.id === id);
    hit = d.shoot(at, 5, charge.at + i * 50);
  }
  assert.equal(hit.killed, true);
  assert.equal(hit.stopped, true);
  const later = run(d, charge.at + 250, charge.at + DRILL.chargeMs + 200);
  assert.equal(later.filter((e) => e.t === 'shot').length, 0, 'no shot');
  assert.equal(d.hp, DRILL.playerHp);
});

test('four drone shots down the player for 3 s, then they are back at full health', () => {
  const d = new Drill({ now: 0, wide: false, random: seeded(6) });
  const events = [];
  let t = 0;
  for (; t <= 40000 && !events.some((e) => e.downed); t += 50)
    events.push(...d.tick(t).map((e) => ({ ...e, at: t })));
  const shots = events.filter((e) => e.t === 'shot');
  const downed = shots.find((e) => e.downed);
  assert.ok(downed, 'downed within 40 s');
  assert.equal(shots.indexOf(downed), 3, 'on the fourth shot');
  assert.equal(downed.hp, 0);
  assert.equal(d.downs, 1);
  assert.equal(d.isDown(t), true);
  assert.equal(d.shoot(d.dronesAt(t)[0], 5, t), null, 'no firing while down');
  const after = run(d, t, t + 15000);
  const up = after.find((e) => e.t === 'up');
  assert.equal(up.at, downed.at + DRILL.downMs);
  assert.equal(d.isDown(up.at), false);
  assert.ok(
    after.every((e) => e.t !== 'charge' || e.at >= up.at + DRILL.attackGapMs[0]),
    'no attack while down, and a gap after getting up',
  );
  assert.ok(after.some((e) => e.t === 'charge'), 'attacks resume');
});
