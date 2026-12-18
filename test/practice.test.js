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
