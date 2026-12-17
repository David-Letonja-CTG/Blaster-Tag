// The match rules. Pure: no sockets, no timers. The server feeds it the time (`now`, ms)
// and broadcasts `snapshot()` whenever a call reports a change.

export const RULES = {
  maxHp: 100,
  damage: 25, // four hits eliminate
  respawnMs: 6000,
  protectMs: 2000, // after respawn: can't be hit
  minHitGapMs: 250, // a shooter can't land hits faster than this
  lobbyDropMs: 20000, // a disconnected player leaves the lobby after this
  killChoices: [3, 5, 10, 15],
};

const MAX_PLAYERS = 12;

export class Game {
  constructor() {
    this.phase = 'lobby'; // 'lobby' | 'playing' | 'over'
    this.killsToWin = 5;
    this.winner = null;
    /** @type {Map<string, any>} */
    this.players = new Map();
  }

  join(id, name, color, now) {
    let p = this.players.get(id);
    if (!p) {
      if (this.players.size >= MAX_PLAYERS) return false;
      p = {
        id,
        name: '',
        color: null,
        hp: RULES.maxHp,
        kills: 0,
        deaths: 0,
        respawnAt: 0,
        protectUntil: 0,
        lastHitAt: -Infinity,
        connected: true,
        leftAt: 0,
      };
      this.players.set(id, p);
      // Someone joining a running match starts dead, so they get a fair respawn.
      if (this.phase === 'playing') {
        p.hp = 0;
        p.respawnAt = now + RULES.respawnMs;
      }
    }
    p.name = cleanName(name);
    p.color = cleanColor(color);
    p.connected = true;
    return true;
  }

  setColor(id, color) {
    const p = this.players.get(id);
    if (!p) return false;
    p.color = cleanColor(color);
    return true;
  }

  disconnect(id, now) {
    const p = this.players.get(id);
    if (!p) return false;
    p.connected = false;
    p.leftAt = now;
    return true;
  }

  start(killsToWin, now) {
    if (this.phase === 'playing') return false;
    const ready = [...this.players.values()].filter((p) => p.connected && p.color);
    if (ready.length < 2) return false;
    if (RULES.killChoices.includes(killsToWin)) this.killsToWin = killsToWin;
    // Players who left are dropped when a new match starts.
    for (const p of this.players.values()) if (!p.connected) this.players.delete(p.id);
    for (const p of this.players.values()) {
      p.hp = RULES.maxHp;
      p.kills = 0;
      p.deaths = 0;
      p.respawnAt = 0;
      p.protectUntil = now + RULES.protectMs;
      p.lastHitAt = -Infinity;
    }
    this.winner = null;
    this.phase = 'playing';
    return true;
  }

  toLobby() {
    if (this.phase === 'lobby') return false;
    this.phase = 'lobby';
    this.winner = null;
    for (const p of this.players.values()) {
      p.hp = RULES.maxHp;
      p.respawnAt = 0;
    }
    return true;
  }

  /** The shooter's phone saw the target's colour under the crosshair. Returns the event or null. */
  hit(shooterId, targetId, now) {
    if (this.phase !== 'playing' || shooterId === targetId) return null;
    const s = this.players.get(shooterId);
    const t = this.players.get(targetId);
    if (!s || !t || s.hp <= 0 || t.hp <= 0) return null;
    if (now < t.protectUntil) return null;
    if (now - s.lastHitAt < RULES.minHitGapMs) return null;
    s.lastHitAt = now;
    t.hp = Math.max(0, t.hp - RULES.damage);
    const killed = t.hp === 0;
    if (killed) {
      t.deaths++;
      t.respawnAt = now + RULES.respawnMs;
      s.kills++;
      if (s.kills >= this.killsToWin) {
        this.phase = 'over';
        this.winner = s.id;
      }
    }
    return { by: s.id, target: t.id, damage: RULES.damage, killed, hp: t.hp };
  }

  /** Respawns and lobby clean-up. Returns true if anything changed. */
  tick(now) {
    let changed = false;
    for (const p of this.players.values()) {
      if (this.phase === 'playing' && p.hp <= 0 && p.respawnAt && now >= p.respawnAt) {
        p.hp = RULES.maxHp;
        p.respawnAt = 0;
        p.protectUntil = now + RULES.protectMs;
        changed = true;
      }
      if (this.phase !== 'playing' && !p.connected && now - p.leftAt >= RULES.lobbyDropMs) {
        this.players.delete(p.id);
        changed = true;
      }
    }
    return changed;
  }

  snapshot(now) {
    return {
      t: 'state',
      phase: this.phase,
      killsToWin: this.killsToWin,
      killChoices: RULES.killChoices,
      maxHp: RULES.maxHp,
      winner: this.winner,
      players: [...this.players.values()].map((p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
        hp: p.hp,
        kills: p.kills,
        deaths: p.deaths,
        connected: p.connected,
        respawnIn: p.hp <= 0 && p.respawnAt ? Math.max(0, p.respawnAt - now) : 0,
        protectedIn: Math.max(0, p.protectUntil - now),
      })),
    };
  }
}

function cleanName(name) {
  const s = String(name ?? '')
    .replace(/[\u0000-\u001f<>]/g, '')
    .trim()
    .slice(0, 16);
  return s || 'Player';
}

function cleanColor(c) {
  if (!c || typeof c !== 'object') return null;
  const h = Number(c.h);
  const s = Number(c.s);
  const v = Number(c.v);
  if (![h, s, v].every(Number.isFinite)) return null;
  return {
    h: ((h % 360) + 360) % 360,
    s: Math.min(1, Math.max(0, s)),
    v: Math.min(1, Math.max(0, v)),
  };
}
