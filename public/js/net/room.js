// A match between phones through the game's server (spec: phone-hosting, design: online-lobbies).
//
// - The host's phone runs the match rules (Game, D3) and sends the state to everyone: on every
//   change, and at least once a second as a heartbeat. Players send their actions to the host.
// - The server only passes messages between the game's phones; it tells everyone when a phone
//   joins (`here`) or its connection closes (`gone`).
// - When the host is gone, or silent for 4 s, the earliest-seated remaining player rebuilds the
//   match from the last state and hosts it. The game keeps its code.
import { Game } from '../game.js';
import { Relay } from './relay.js';

export const HEARTBEAT_MS = 1000;
export const HOST_SILENT_MS = 4000;

/**
 * Who hosts after `gone` left: the lowest seat among the players still connected in the last
 * state who are still in the game, and this phone itself (design: host takeover).
 * @param {{id: string, seat: number, connected: boolean}[]} players
 * @param {{gone: string | null, me: string, linked: (id: string) => boolean}} opts
 */
export function chooseHost(players, { gone, me, linked }) {
  let best = null;
  for (const p of players) {
    if (p.id === gone) continue;
    if (p.id !== me && (!p.connected || !linked(p.id))) continue;
    if (!best || p.seat < best.seat) best = p;
  }
  return best ? best.id : me;
}

export class Room {
  /**
   * @param {{
   *   id: string,
   *   profile: () => {name: string, color: any},
   *   onState: (snap: any) => void,
   *   onEvent: (ev: any) => void,
   *   onHostChange: (hostId: string, previous: string | null) => void,
   *   onCode?: (code: string) => void,
   *   onJoined?: () => void,
   *   onFail?: (reason: string) => void,
   *   onConnection?: (up: boolean) => void,
   *   relay?: object,  Relay options for tests (url, connect)
   * }} opts
   */
  constructor(opts) {
    this.opts = opts;
    this.id = opts.id;
    this.code = null;
    /** @type {Set<string>} the other phones in the game right now */
    this.members = new Set();
    this.hostId = null;
    this.game = null;
    this.state = null;
    this.lastHostAt = 0;
    this.lastBroadcast = 0;
    this.listed = ''; // what the open games list last heard about this game
    this.closed = false;
    this.net = new Relay({
      ...opts.relay,
      onOpened: (code) => this.#opened(code),
      onEntered: (code, members, again) => this.#entered(code, members, again),
      onRefused: (reason) => this.opts.onFail?.(reason),
      onMessage: (from, msg) => this.#receive(from, msg, performance.now()),
      onHere: (id) => this.members.add(id),
      onGone: (id) => this.#gone(id),
      onConnection: (up) => this.opts.onConnection?.(up),
    });
    this.timer = setInterval(() => this.#tick(), 200);
  }

  get isHost() {
    return this.hostId === this.id;
  }

  /** Hosts a new game: the server gives it a code (onCode). */
  host() {
    this.net.open(this.id, this.opts.profile().name);
  }

  /** Joins the game with this code (onJoined once the host welcomes us, or onFail). */
  join(code) {
    this.net.enter(this.id, code);
  }

  /** A player's action (hello, start, lobby, hit, shot): handled here if hosting, else sent to the host. */
  send(msg) {
    if (this.isHost) this.#act(this.id, msg, performance.now());
    else if (this.hostId) this.net.to(this.hostId, msg);
  }

  leave() {
    this.closed = true;
    clearInterval(this.timer);
    this.net.close();
  }

  // ---- the server's news ----

  #opened(code) {
    const now = performance.now();
    this.code = code;
    this.hostId = this.id;
    this.game = new Game();
    const { name, color } = this.opts.profile();
    this.game.join(this.id, name, color, now);
    this.opts.onCode?.(code);
    this.#broadcastState(now);
  }

  #entered(code, members, again) {
    this.code = code;
    this.members = new Set(members.filter((id) => id !== this.id));
    this.opts.onCode?.(code);
    if (again && this.isHost) {
      // Back after a drop while hosting: everyone hears our state, and rival hosts settle it.
      this.#broadcastState(performance.now());
    } else {
      // A new player, or back after a drop: the host (whoever it is) answers with welcome.
      const to = this.hostId && this.members.has(this.hostId) ? this.hostId : '*';
      this.net.to(to, { t: 'hello', ...this.opts.profile() });
    }
  }

  #gone(id) {
    this.members.delete(id);
    if (this.closed) return;
    const now = performance.now();
    if (this.isHost) {
      if (this.game.disconnect(id, now)) this.#broadcastState(now);
    } else if (id === this.hostId) {
      this.#hostLost(now);
    }
  }

  // ---- messages from the other phones ----

  #receive(from, msg, now) {
    if (!msg || typeof msg !== 'object') return;
    switch (msg.t) {
      case 'hello':
        if (!this.isHost) return;
        {
          const joined = this.game.join(from, msg.name, msg.color, now);
          if (joined === 'full') return this.net.to(from, { t: 'full' });
          // Someone already wears that colour: a new player can't join with it.
          if (joined === 'colour' && !this.game.players.has(from))
            return this.net.to(from, { t: 'taken' });
        }
        this.net.to(from, { t: 'welcome', host: this.id });
        this.#broadcastState(now);
        return;
      case 'welcome':
        if (msg.host !== from) return;
        if (this.hostId !== from) {
          const previous = this.hostId;
          this.hostId = from;
          if (previous) this.opts.onHostChange(from, previous);
        }
        this.lastHostAt = now;
        this.opts.onJoined?.();
        return;
      case 'full':
        this.opts.onFail?.('full');
        return;
      case 'taken':
        this.opts.onFail?.('colour');
        return;
      case 'state':
        this.#receiveState(msg, from, now);
        return;
      case 'hit':
      case 'shot':
        if (from === this.hostId && !this.isHost) this.opts.onEvent(msg);
        else if (this.isHost) this.#act(from, msg, now);
        return;
      case 'moved':
        // Our host stepped down in favour of another phone.
        if (from === this.hostId && !this.isHost && this.members.has(msg.host)) {
          this.hostId = msg.host;
          this.lastHostAt = now;
          this.opts.onHostChange(msg.host, from);
        }
        return;
      default:
        if (this.isHost) this.#act(from, msg, now);
    }
  }

  // ---- the host's side ----

  #act(from, msg, now) {
    const g = this.game;
    switch (msg.t) {
      case 'hello': // the host changed its own name or shirt
        if (g.join(from, msg.name, msg.color, now)) this.#broadcastState(now);
        break;
      case 'start':
        if (g.start(Number(msg.killsToWin), now)) this.#broadcastState(now);
        break;
      case 'lobby':
        if (g.toLobby()) this.#broadcastState(now);
        break;
      case 'hit': {
        const ev = g.hit(from, String(msg.target), now);
        if (ev) {
          // The shooter's compass heading rides along for the hit player's arc; no rule uses it.
          const dir = Number.isFinite(msg.dir) ? ((msg.dir % 360) + 360) % 360 : null;
          this.#emit({ t: 'hit', ...ev, dir });
          this.#broadcastState(now);
        }
        break;
      }
      case 'shot':
        this.#emit({ t: 'shot', by: from });
        break;
    }
  }

  #emit(ev) {
    this.net.to('*', ev);
    this.opts.onEvent(ev);
  }

  #broadcastState(now) {
    const snap = { ...this.game.snapshot(now), host: this.id };
    this.net.to('*', snap);
    this.lastBroadcast = now;
    this.state = snap;
    this.opts.onState(snap);
    // The open games list shows the host's name, whether a match is on, and the shirt colours
    // worn, so a player sees which games their shirt can join.
    const { name } = this.opts.profile();
    const hues = snap.players.filter((p) => p.color).map((p) => Math.round(p.color.h));
    const listed = `${name}|${snap.phase === 'playing'}|${hues}`;
    if (listed !== this.listed) {
      this.listed = listed;
      this.net.status(name, snap.phase === 'playing', hues);
    }
  }

  // ---- the players' side ----

  #seat(id, snap = this.state) {
    return snap?.players.find((p) => p.id === id)?.seat ?? Infinity;
  }

  #receiveState(snap, from, now) {
    if (snap.host !== from) return;
    if (this.isHost) {
      // Two hosts. A host the other side marks as left steps down (an old host coming back).
      // Otherwise the earlier seat keeps it, unless this host already took over from that one.
      const meThere = snap.players.find((p) => p.id === this.id);
      const tookOverFromThem = this.game.players.get(from)?.connected === false;
      if (
        !meThere?.connected ||
        (!tookOverFromThem && this.#seat(from, snap) < this.#seat(this.id, snap))
      ) {
        this.#stepDown(from, now);
      } else {
        this.net.to(from, { ...this.game.snapshot(now), host: this.id });
        return;
      }
    } else if (from !== this.hostId) {
      // Follow another host only once ours is gone or silent; rival hosts settle it themselves.
      const ours = this.hostId && this.members.has(this.hostId);
      if (ours && now - this.lastHostAt < HOST_SILENT_MS) return;
      const previous = this.hostId;
      this.hostId = from;
      if (previous) this.opts.onHostChange(from, previous);
    }
    this.state = snap;
    this.lastHostAt = now;
    this.opts.onState(snap);
    const me = snap.players.find((p) => p.id === this.id);
    if (me && !me.connected) this.net.to(from, { t: 'hello', ...this.opts.profile() });
  }

  #stepDown(newHost, now) {
    const previous = this.hostId;
    this.game = null;
    this.listed = '';
    this.hostId = newHost;
    this.lastHostAt = now;
    for (const id of this.members) if (id !== newHost) this.net.to(id, { t: 'moved', host: newHost });
    this.net.to(newHost, { t: 'hello', ...this.opts.profile() });
    this.opts.onHostChange(newHost, previous);
  }

  #hostLost(now) {
    const gone = this.hostId;
    if (!this.state) {
      this.hostId = null;
      this.opts.onFail?.('lost');
      return;
    }
    const next = chooseHost(this.state.players, {
      gone,
      me: this.id,
      linked: (id) => this.members.has(id),
    });
    if (next === this.id) {
      this.game = Game.restore(this.state, now);
      for (const p of this.game.players.values()) {
        if (p.id !== this.id && !this.members.has(p.id)) this.game.disconnect(p.id, now);
      }
      const { name, color } = this.opts.profile();
      this.game.join(this.id, name, color, now);
      this.hostId = this.id;
      this.#broadcastState(now);
    } else {
      this.hostId = next;
      this.lastHostAt = now; // give the new host time to speak
    }
    this.opts.onHostChange(this.hostId, gone);
  }

  #tick() {
    const now = performance.now();
    if (this.isHost) {
      const changed = this.game.tick(now);
      if (changed || now - this.lastBroadcast >= HEARTBEAT_MS) this.#broadcastState(now);
    } else if (this.hostId && this.state && now - this.lastHostAt > HOST_SILENT_MS) {
      this.#hostLost(now);
    }
  }
}
