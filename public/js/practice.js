// Target practice: a round alone against virtual drones (spec: practice). Pure: the caller
// gives the time and a random source, and draws the drones where `dronesAt` says.
import { RULES } from './game.js';

export const DRILL = {
  durationMs: 60000,
  alive: 3, // drones up at once
  replaceMs: 600, // a destroyed drone's replacement appears after this
  hp: RULES.maxHp, // a drone takes as many hits as a player
  damage: RULES.damage,
  // Drones fire back: the player has a player's health and takes a player's damage.
  playerHp: RULES.maxHp,
  graceMs: 3000, // no attack before this far into the round
  attackGapMs: [3500, 6000], // from one shot (or getting back up) to the next charge
  chargeMs: 1200, // the warning before a drone fires
  downMs: 3000,
};

/** Degrees in (−180, 180]. */
export function wrap180(deg) {
  const d = (((deg + 180) % 360) + 360) % 360 - 180;
  return d === -180 ? 180 : d;
}

/** How far apart two directions are, in degrees (yaw across, pitch up). */
export function angleBetween(a, b) {
  return Math.hypot(wrap180(a.yaw - b.yaw), a.pitch - b.pitch);
}

export class Drill {
  /**
   * @param {{ now: number, wide: boolean, startYaw?: number, random?: () => number }} o
   *   `wide`: the phone reports where it faces, so drones go all around the player;
   *   otherwise they float within the screen, around yaw 0 and pitch 0.
   */
  constructor({ now, wide, startYaw = 0, random = Math.random }) {
    this.wide = wide;
    this.startYaw = startYaw;
    this.random = random;
    this.startedAt = now;
    this.endsAt = now + DRILL.durationMs;
    this.drones = [];
    this.due = []; // times at which replacements appear
    this.nextId = 1;
    this.score = 0;
    this.shots = 0;
    this.hits = 0;
    this.hp = DRILL.playerHp;
    this.downs = 0;
    this.down = false;
    this.downUntil = 0;
    this.charging = null; // { droneId, firesAt }
    this.nextAttackAt = now + DRILL.graceMs;
    for (let i = 0; i < DRILL.alive; i++) this.#spawn(now);
  }

  running(now) {
    return now < this.endsAt;
  }

  timeLeft(now) {
    return Math.max(0, this.endsAt - now);
  }

  /** Ends the round now (the time-up path, also used by tests). */
  finish(now) {
    this.endsAt = Math.min(this.endsAt, now);
  }

  get accuracy() {
    return this.shots ? this.hits / this.shots : 0;
  }

  isDown(now) {
    return this.down && now < this.downUntil;
  }

  /**
   * Moves the round on: replacements, getting back up, and the drones' attacks. Returns what
   * happened for the screen to show: { t: 'charge', drone }, { t: 'shot', drone, damage, hp,
   * downed }, { t: 'up' }.
   */
  tick(now) {
    const events = [];
    if (!this.running(now)) return events;
    while (this.due.length && this.due[0] <= now) {
      this.due.shift();
      this.#spawn(now);
    }
    if (this.down && now >= this.downUntil) {
      this.down = false;
      this.hp = DRILL.playerHp;
      this.nextAttackAt = now + this.#gap();
      events.push({ t: 'up' });
    }
    if (this.charging && now >= this.charging.firesAt) {
      const drone = this.drones.find((d) => d.id === this.charging.droneId);
      this.charging = null;
      this.nextAttackAt = now + this.#gap();
      if (drone && !this.down) {
        this.hp = Math.max(0, this.hp - DRILL.damage);
        const downed = this.hp === 0;
        if (downed) {
          this.down = true;
          this.downs++;
          this.downUntil = now + DRILL.downMs;
        }
        events.push({ t: 'shot', drone, damage: DRILL.damage, hp: this.hp, downed });
      }
    } else if (!this.charging && !this.down && now >= this.nextAttackAt && this.drones.length) {
      const drone = this.drones[Math.floor(this.random() * this.drones.length)];
      this.charging = { droneId: drone.id, firesAt: now + DRILL.chargeMs };
      events.push({ t: 'charge', drone });
    }
    return events;
  }

  /** Each live drone with where it is now: [{ drone, yaw, pitch }]. */
  dronesAt(now) {
    return this.drones.map((d) => ({ drone: d, ...this.#where(d, now) }));
  }

  /** The drone inside the crosshair (`radius` degrees around `view`), nearest first, or null. */
  aimed(view, radius, now) {
    let best = null;
    let bestDist = Infinity;
    for (const p of this.dronesAt(now)) {
      const dist = angleBetween(p, view);
      if (dist <= radius && dist < bestDist) {
        best = p.drone;
        bestDist = dist;
      }
    }
    return best;
  }

  /**
   * A shot: `{ drone, damage, killed, stopped }` on a hit (`stopped`: the drone was charging and
   * its shot is cancelled), null on a miss, while down, or after time is up.
   */
  shoot(view, radius, now) {
    if (!this.running(now) || this.isDown(now)) return null;
    this.shots++;
    const d = this.aimed(view, radius, now);
    if (!d) return null;
    this.hits++;
    d.hp = Math.max(0, d.hp - DRILL.damage);
    const killed = d.hp === 0;
    if (killed) {
      this.score++;
      this.drones = this.drones.filter((x) => x !== d);
      this.due.push(now + DRILL.replaceMs);
    }
    // Destroying a charging drone stops its shot.
    const stopped = killed && this.charging?.droneId === d.id;
    if (stopped) {
      this.charging = null;
      this.nextAttackAt = now + this.#gap();
    }
    return { drone: d, damage: DRILL.damage, killed, stopped };
  }

  #gap() {
    const [lo, hi] = DRILL.attackGapMs;
    return lo + this.random() * (hi - lo);
  }

  #where(d, now) {
    const t = now - d.bornAt;
    return {
      yaw: d.yaw + Math.sin(t * 0.0007 + d.phase) * (this.wide ? 6 : 4),
      pitch: d.pitch + Math.cos(t * 0.0011 + d.phase) * 3,
    };
  }

  #spawn(now) {
    const r = this.random;
    const first = this.nextId === 1;
    const gap = this.wide ? 25 : 10;
    let spot = null;
    for (let tries = 0; tries < 30 && !spot; tries++) {
      const yaw = this.wide
        ? first
          ? this.startYaw + (r() * 2 - 1) * 15
          : r() * 360
        : (r() * 2 - 1) * 14;
      const pitch = this.wide ? -8 + r() * 30 : (r() * 2 - 1) * 20;
      const candidate = { yaw: ((yaw % 360) + 360) % 360, pitch };
      const clear = this.dronesAt(now).every((p) => angleBetween(p, candidate) >= gap);
      if (clear || tries === 29) spot = candidate;
    }
    this.drones.push({
      id: this.nextId++,
      hp: DRILL.hp,
      bornAt: now,
      phase: r() * Math.PI * 2,
      ...spot,
    });
  }
}
