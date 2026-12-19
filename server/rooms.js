// The open games and their members, kept in memory (spec: phone-hosting, design: online-lobbies).
// The server only passes messages between a game's phones and lists the games; it never reads the
// messages it relays and never runs match rules (D3). Pure: no sockets or timers, so Node tests
// drive it with fake connections and a fake clock.

export const LIMITS = {
  players: 8, // the game's own limit (game.js MAX_PLAYERS)
  rooms: 200,
  listed: 30,
  emptyGraceMs: 60_000, // a game stays open this long after its last player leaves
  failedTries: 20, // wrong codes per address per minute (a 4-digit code is easy to guess)
  triesWindowMs: 60_000,
  nameLength: 24,
};

const isId = (v) => typeof v === 'string' && /^[\w-]{1,40}$/.test(v);
const cleanName = (v) =>
  String(v ?? '')
    .replace(/[\u0000-\u001f]/g, '')
    .trim()
    .slice(0, LIMITS.nameLength);

/**
 * A connection is any object with `send(message)`; the registry remembers which game and player it
 * is. Every method returns nothing; replies and relayed messages go out through `send`.
 */
export class Rooms {
  /** @param {{ now?: () => number, random?: () => number }} [o] */
  constructor({ now = () => Date.now(), random = Math.random } = {}) {
    this.now = now;
    this.random = random;
    /** @type {Map<string, {code: string, name: string, playing: boolean, openedAt: number, emptySince: number | null, members: Map<string, any>}>} */
    this.rooms = new Map();
    /** @type {Map<any, {code: string, id: string}>} which game and player each connection is */
    this.conns = new Map();
    /** @type {Map<string, {count: number, since: number}>} wrong codes by address */
    this.tries = new Map();
  }

  /** Hosts a new game; its first member is `conn`. */
  open(conn, { id, name }) {
    if (!isId(id)) return conn.send({ t: 'refused', reason: 'bad' });
    this.leave(conn);
    if (this.rooms.size >= LIMITS.rooms) this.sweep();
    if (this.rooms.size >= LIMITS.rooms) return conn.send({ t: 'refused', reason: 'server-full' });
    let code;
    do code = String(1000 + Math.floor(this.random() * 9000));
    while (this.rooms.has(code));
    this.rooms.set(code, {
      code,
      name: cleanName(name) || 'Player',
      playing: false,
      openedAt: this.now(),
      emptySince: null,
      members: new Map([[id, conn]]),
    });
    this.conns.set(conn, { code, id });
    conn.send({ t: 'opened', code });
  }

  /**
   * Joins a game by its code. The same player id entering again (a reconnect) replaces its old
   * connection, which is told so and should be closed.
   */
  enter(conn, { id, code }, addr = '') {
    if (!isId(id)) return conn.send({ t: 'refused', reason: 'bad' });
    const now = this.now();
    const t = this.tries.get(addr);
    if (t && now - t.since < LIMITS.triesWindowMs && t.count >= LIMITS.failedTries) {
      return conn.send({ t: 'refused', reason: 'busy' });
    }
    const room = this.rooms.get(String(code));
    if (!room) {
      if (!t || now - t.since >= LIMITS.triesWindowMs) this.tries.set(addr, { count: 1, since: now });
      else t.count++;
      return conn.send({ t: 'refused', reason: 'code' });
    }
    const old = room.members.get(id);
    if (!old && room.members.size >= LIMITS.players) {
      return conn.send({ t: 'refused', reason: 'full' });
    }
    if (this.conns.get(conn)?.code !== room.code || old !== conn) this.leave(conn);
    if (old && old !== conn) {
      this.conns.delete(old);
      old.send({ t: 'replaced' });
    }
    room.members.set(id, conn);
    room.emptySince = null;
    this.conns.set(conn, { code: room.code, id });
    conn.send({ t: 'entered', code: room.code, members: [...room.members.keys()] });
    for (const [other, c] of room.members) if (other !== id) c.send({ t: 'here', id });
  }

  /** Passes `msg` unread to one member (`to` an id) or to every other member (`to` '*'). */
  relay(conn, { to, msg }) {
    const me = this.conns.get(conn);
    const room = me && this.rooms.get(me.code);
    if (!room) return;
    const out = { t: 'from', from: me.id, msg };
    if (to === '*') {
      for (const [id, c] of room.members) if (id !== me.id) c.send(out);
    } else {
      room.members.get(String(to))?.send(out);
    }
  }

  /** What the list shows about a game, as its host reports it. */
  status(conn, { name, playing, hues }) {
    const me = this.conns.get(conn);
    const room = me && this.rooms.get(me.code);
    if (!room) return;
    const clean = cleanName(name);
    if (clean) room.name = clean;
    room.playing = !!playing;
    // The hues of the shirts worn, so the list can show where a colour is taken.
    room.hues = Array.isArray(hues)
      ? hues
          .filter((h) => Number.isFinite(h))
          .slice(0, LIMITS.players)
          .map((h) => Math.round(((h % 360) + 360) % 360))
      : [];
  }

  /** The connection is gone (closed, or left the game): the others hear `gone`. */
  leave(conn) {
    const me = this.conns.get(conn);
    if (!me) return;
    this.conns.delete(conn);
    const room = this.rooms.get(me.code);
    if (!room || room.members.get(me.id) !== conn) return;
    room.members.delete(me.id);
    for (const c of room.members.values()) c.send({ t: 'gone', id: me.id });
    if (room.members.size === 0) room.emptySince = this.now();
  }

  /** Games with players, newest first, without their codes. */
  list() {
    return [...this.rooms.values()]
      .filter((r) => r.members.size > 0)
      .sort((a, b) => b.openedAt - a.openedAt)
      .slice(0, LIMITS.listed)
      .map((r) => ({ name: r.name, players: r.members.size, playing: r.playing, hues: r.hues ?? [] }));
  }

  /** Closes games empty for longer than the grace, and forgets old wrong-code counts. */
  sweep() {
    const now = this.now();
    for (const [code, r] of this.rooms) {
      if (r.emptySince !== null && now - r.emptySince >= LIMITS.emptyGraceMs) this.rooms.delete(code);
    }
    for (const [addr, t] of this.tries) {
      if (now - t.since >= LIMITS.triesWindowMs) this.tries.delete(addr);
    }
  }
}
