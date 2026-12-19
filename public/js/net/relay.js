// One WebSocket to the game's server, which passes messages between a game's phones (design:
// online-lobbies). It reconnects by itself and re-enters the same game as the same player (spec:
// phone-hosting, Staying connected).

const RETRY_MS = [500, 1000, 2000, 3000, 5000];
/** How long to wait for the server before saying the phone can't reach it. */
export const CONNECT_MS = 8000;

export function roomsUrl(loc = location) {
  return `${loc.protocol === 'https:' ? 'wss' : 'ws'}://${loc.host}/rooms`;
}

export class Relay {
  /**
   * @param {{
   *   url?: string,
   *   connect?: (url: string) => any,  a WebSocket-like object (tests pass a fake)
   *   onOpened: (code: string) => void,
   *   onEntered: (code: string, members: string[], again: boolean) => void,
   *   onRefused: (reason: string) => void,
   *   onMessage: (from: string, msg: any) => void,
   *   onHere: (id: string) => void,
   *   onGone: (id: string) => void,
   *   onConnection: (up: boolean) => void,
   * }} h
   */
  constructor(h) {
    this.h = h;
    this.url = h.url ?? roomsUrl();
    this.connect = h.connect ?? ((url) => new WebSocket(url));
    this.ws = null;
    this.up = false;
    this.closed = false;
    this.tries = 0;
    this.want = null; // what to ask the server for on (re)connecting: open or enter
    this.code = null;
    this.retry = null;
  }

  /** Hosts a new game. */
  open(id, name) {
    this.want = { t: 'open', id, name };
    this.#request();
  }

  /** Joins a game by its code. */
  enter(id, code) {
    this.want = { t: 'enter', id, code: String(code) };
    this.#request();
  }

  /** Sends `msg` to one player (an id) or to every other player in the game ('*'). */
  to(to, msg) {
    this.#send({ t: 'to', to, msg });
  }

  /** What the open games list shows about this game (sent by its host). */
  status(name, playing, hues) {
    this.#send({ t: 'status', name, playing, hues });
  }

  close() {
    this.closed = true;
    clearTimeout(this.retry);
    if (this.ws) {
      this.#send({ t: 'leave' });
      this.ws.onclose = null;
      this.ws.close();
    }
  }

  #send(m) {
    if (this.up) this.ws.send(JSON.stringify(m));
  }

  #request() {
    if (this.up) this.ws.send(JSON.stringify(this.want));
    else if (!this.ws) this.#connect();
  }

  #connect() {
    const ws = this.connect(this.url);
    this.ws = ws;
    ws.onopen = () => {
      this.up = true;
      this.tries = 0;
      this.h.onConnection(true);
      if (this.want) ws.send(JSON.stringify(this.want));
    };
    // A socket replaced by a newer one may still deliver a last message: only the current one counts.
    ws.onmessage = (e) => ws === this.ws && this.#receive(e.data);
    ws.onerror = () => {};
    ws.onclose = () => {
      if (ws !== this.ws) return;
      const wasUp = this.up;
      this.up = false;
      this.ws = null;
      if (this.closed) return;
      if (wasUp) this.h.onConnection(false);
      // Never reached the server: give up after a while unless in a game already.
      if (!wasUp && !this.code && this.tries >= 2) return this.h.onRefused('offline');
      this.retry = setTimeout(() => this.#connect(), RETRY_MS[Math.min(this.tries++, RETRY_MS.length - 1)]);
    };
  }

  #receive(data) {
    let m;
    try {
      m = JSON.parse(data);
    } catch {
      return;
    }
    switch (m.t) {
      case 'opened':
        this.code = m.code;
        // Reconnecting re-enters this game, which keeps its code for a minute when empty.
        this.want = { t: 'enter', id: this.want.id, code: m.code };
        this.h.onOpened(m.code);
        return;
      case 'entered': {
        const again = this.code === m.code;
        this.code = m.code;
        this.h.onEntered(m.code, m.members, again);
        return;
      }
      case 'refused':
        if (this.code && m.reason === 'code') this.code = null; // the game closed while we were away
        this.h.onRefused(m.reason);
        return;
      case 'from':
        this.h.onMessage(m.from, m.msg);
        return;
      case 'here':
        this.h.onHere(m.id);
        return;
      case 'gone':
        this.h.onGone(m.id);
        return;
      case 'replaced':
        // This phone joined again on a newer connection; this one is closing.
        this.closed = true;
        return;
    }
  }
}
