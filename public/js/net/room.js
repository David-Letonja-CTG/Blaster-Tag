// A match between phones with no server (spec: phone-hosting, design: phone-hosted-play).
//
// - The host runs the match rules (Game) and sends the state to everyone: on every change, and at
//   least once a second as a heartbeat. Players send their actions to the host.
// - The first link to the host comes from two QR codes. Every other link (player ↔ player) is
//   negotiated through the host, so everyone ends up linked to everyone.
// - When the host goes silent, the earliest-seated remaining player rebuilds the match from the
//   last state and hosts it.
import { Game } from '../game.js';
import { Link } from './link.js';
import { fromCode, isCode, toCode } from './signal.js';

export const HEARTBEAT_MS = 1000;
export const HOST_SILENT_MS = 4000;
export const CONNECT_MS = 15000;
const MESH_RETRY_MS = 10000;

/**
 * Who hosts after `gone` left: the lowest seat among the players still connected in the last
 * state that this phone has a link to, and this phone itself (design: host takeover).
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
   *   onJoined?: () => void,
   *   onFail?: (reason: 'full' | 'lost') => void,
   * }} opts
   */
  constructor(opts) {
    this.opts = opts;
    this.id = opts.id;
    /** @type {Map<string, Link>} open links by player id */
    this.links = new Map();
    /** @type {Map<string, {link: Link, at: number}>} player links being negotiated through the host */
    this.meshPending = new Map();
    this.invite = null; // the host's link waiting for a QR reply
    this.joinLink = null; // the joiner's link to the host, until welcomed
    this.hostId = null;
    this.game = null;
    this.state = null;
    this.lastHostAt = 0;
    this.lastBroadcast = 0;
    this.closed = false;
    this.timer = setInterval(() => this.#tick(), 200);
    this.handlers = {
      onOpen: (l) => this.#opened(l),
      onMessage: (m, l) => this.#receive(m, l),
      onClose: (l) => this.#closedLink(l),
    };
  }

  get isHost() {
    return this.hostId === this.id;
  }

  // ---- hosting ----

  host() {
    const now = performance.now();
    this.hostId = this.id;
    this.game = new Game();
    const { name, color } = this.opts.profile();
    this.game.join(this.id, name, color, now);
    this.#broadcastState(now);
  }

  /** Host: a fresh offer for one joiner, as a signal code for a QR. */
  async makeInvite() {
    this.invite?.close();
    const link = new Link(this.handlers);
    this.invite = link;
    const sdp = await link.offer();
    return toCode('offer', sdp);
  }

  /** Host: the joiner's reply code. Resolves with their id once they are in; rejects after 15 s. */
  acceptReply(code) {
    if (!isCode(code, 'answer')) return Promise.reject(new Error('not-reply'));
    const link = this.invite;
    if (!link) return Promise.reject(new Error('no-invite'));
    this.invite = null;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        link.close();
        reject(new Error('connect'));
      }, CONNECT_MS);
      link.onJoin = (id) => {
        clearTimeout(timer);
        resolve(id);
      };
      link.accept(fromCode(code).sdp).catch((e) => {
        clearTimeout(timer);
        reject(e);
      });
    });
  }

  // ---- joining ----

  /** Joiner: answers the host's code; resolves with the reply code to show. */
  async join(code) {
    if (!isCode(code, 'offer')) throw new Error('not-invite');
    this.joinLink?.close();
    const link = new Link(this.handlers);
    this.joinLink = link;
    const sdp = await link.answer(fromCode(code).sdp);
    return toCode('answer', sdp);
  }

  // ---- playing ----

  /** A player's action (hello, start, lobby, hit, shot): handled here if hosting, else sent to the host. */
  send(msg) {
    if (msg.t === 'hello') msg = { ...msg, id: this.id };
    if (this.isHost) this.#act(this.id, msg, performance.now());
    else this.links.get(this.hostId)?.send(msg);
  }

  leave() {
    this.closed = true;
    clearInterval(this.timer);
    this.invite?.close();
    this.joinLink?.close();
    for (const { link } of this.meshPending.values()) link.close();
    for (const l of this.links.values()) {
      l.peerId = null; // no host takeover for our own leaving
      l.close();
    }
    this.links.clear();
  }

  // ---- links ----

  #opened(link) {
    if (link === this.joinLink) {
      link.send({ t: 'hello', id: this.id, ...this.opts.profile() });
      return;
    }
    if (link.peerId && this.meshPending.get(link.peerId)?.link === link) {
      this.meshPending.delete(link.peerId);
      this.links.get(link.peerId)?.close();
      this.links.set(link.peerId, link);
    }
    // the host's invite link waits for the joiner's hello
  }

  #closedLink(link) {
    const id = link.peerId;
    if (!id || this.closed) return;
    if (this.meshPending.get(id)?.link === link) this.meshPending.delete(id);
    if (this.links.get(id) !== link) return;
    this.links.delete(id);
    const now = performance.now();
    if (this.isHost) {
      if (this.game.disconnect(id, now)) this.#broadcastState(now);
    } else if (id === this.hostId) {
      this.#hostLost(now);
    }
  }

  #receive(msg, link) {
    const now = performance.now();
    const from = link.peerId;
    switch (msg.t) {
      case 'hello':
        if (!this.isHost || typeof msg.id !== 'string') return;
        if (link.peerId !== msg.id) {
          const old = this.links.get(msg.id);
          if (old && old !== link) {
            old.peerId = null;
            old.close();
          }
          link.peerId = msg.id;
        }
        this.links.set(msg.id, link);
        if (!this.game.join(msg.id, msg.name, msg.color, now)) {
          link.send({ t: 'full' });
          setTimeout(() => link.close(), 500);
          return;
        }
        link.send({ t: 'welcome', host: this.id });
        link.onJoin?.(msg.id);
        link.onJoin = null;
        this.#broadcastState(now);
        return;
      case 'welcome':
        if (link !== this.joinLink) return;
        this.joinLink = null;
        link.peerId = msg.host;
        this.links.set(msg.host, link);
        this.hostId = msg.host;
        this.lastHostAt = now;
        this.opts.onJoined?.();
        return;
      case 'full':
        this.opts.onFail?.('full');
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
        if (from === this.hostId && !this.isHost && this.links.get(msg.host)?.open) {
          this.hostId = msg.host;
          this.lastHostAt = now;
          this.opts.onHostChange(msg.host, from);
        }
        return;
      case 'sig':
        if (msg.to !== this.id) {
          if (this.isHost) this.links.get(msg.to)?.send(msg);
          return;
        }
        if (msg.kind === 'offer') this.#acceptMeshOffer(msg.from, msg.sdp, now);
        else this.meshPending.get(msg.from)?.link.accept(msg.sdp).catch(() => {});
        return;
      default:
        if (this.isHost && from) this.#act(from, msg, now);
    }
  }

  // ---- the host's side ----

  #act(from, msg, now) {
    const g = this.game;
    switch (msg.t) {
      case 'hello':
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
    for (const l of this.links.values()) l.send(ev);
    this.opts.onEvent(ev);
  }

  #broadcastState(now) {
    const snap = { ...this.game.snapshot(now), host: this.id };
    for (const l of this.links.values()) l.send(snap);
    this.lastBroadcast = now;
    this.state = snap;
    this.opts.onState(snap);
  }

  // ---- the players' side ----

  #seat(id, snap = this.state) {
    return snap?.players.find((p) => p.id === id)?.seat ?? Infinity;
  }

  #receiveState(snap, from, now) {
    if (!from || snap.host !== from) return;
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
        this.links.get(from)?.send({ ...this.game.snapshot(now), host: this.id });
        return;
      }
    } else if (from !== this.hostId) {
      // Follow another host only once ours is gone; rival hosts settle it between themselves.
      if (this.links.get(this.hostId)?.open) return;
      const previous = this.hostId;
      this.hostId = from;
      this.opts.onHostChange(from, previous);
    }
    this.state = snap;
    this.lastHostAt = now;
    this.opts.onState(snap);
    const me = snap.players.find((p) => p.id === this.id);
    if (me && !me.connected) this.links.get(from)?.send({ t: 'hello', id: this.id, ...this.opts.profile() });
    this.#meshUp(snap, now);
  }

  #stepDown(newHost, now) {
    const previous = this.hostId;
    this.game = null;
    this.hostId = newHost;
    this.lastHostAt = now;
    for (const [id, l] of this.links) if (id !== newHost) l.send({ t: 'moved', host: newHost });
    this.links.get(newHost)?.send({ t: 'hello', id: this.id, ...this.opts.profile() });
    this.opts.onHostChange(newHost, previous);
  }

  #hostLost(now) {
    const gone = this.hostId;
    const old = this.links.get(gone);
    if (old) {
      this.links.delete(gone);
      old.peerId = null;
      old.close();
    }
    if (!this.state) {
      this.hostId = null;
      this.opts.onFail?.('lost');
      return;
    }
    const next = chooseHost(this.state.players, {
      gone,
      me: this.id,
      linked: (id) => !!this.links.get(id)?.open,
    });
    if (next === this.id) {
      this.game = Game.restore(this.state, now);
      for (const p of this.game.players.values()) {
        if (p.id !== this.id && !this.links.get(p.id)?.open) this.game.disconnect(p.id, now);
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

  /** Links this phone to players it has no link to yet; the later seat makes the offer. */
  #meshUp(snap, now) {
    const mySeat = this.#seat(this.id, snap);
    for (const p of snap.players) {
      if (p.id === this.id || p.id === this.hostId || !p.connected) continue;
      if (this.links.has(p.id) || this.meshPending.has(p.id)) continue;
      if (mySeat > p.seat) this.#startMesh(p.id, now);
    }
  }

  async #startMesh(peer, now) {
    const link = new Link(this.handlers);
    link.peerId = peer;
    this.meshPending.set(peer, { link, at: now });
    try {
      const sdp = await link.offer();
      this.links.get(this.hostId)?.send({ t: 'sig', to: peer, from: this.id, kind: 'offer', sdp });
    } catch {
      link.close();
    }
  }

  async #acceptMeshOffer(from, sdp, now) {
    this.meshPending.get(from)?.link.close();
    const link = new Link(this.handlers);
    link.peerId = from;
    this.meshPending.set(from, { link, at: now });
    try {
      const answer = await link.answer(sdp);
      const via = this.isHost ? this.links.get(from) : this.links.get(this.hostId);
      via?.send({ t: 'sig', to: from, from: this.id, kind: 'answer', sdp: answer });
    } catch {
      link.close();
    }
  }

  #tick() {
    const now = performance.now();
    if (this.isHost) {
      const changed = this.game.tick(now);
      if (changed || now - this.lastBroadcast >= HEARTBEAT_MS) this.#broadcastState(now);
    } else if (this.hostId && now - this.lastHostAt > HOST_SILENT_MS) {
      this.#hostLost(now);
    }
    for (const [peer, { link, at }] of this.meshPending) {
      if (now - at > MESH_RETRY_MS) {
        this.meshPending.delete(peer);
        link.peerId = null;
        link.close();
      }
    }
  }
}
