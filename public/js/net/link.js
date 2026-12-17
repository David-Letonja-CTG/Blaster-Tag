// One direct link between two phones: a WebRTC connection with one reliable, ordered data channel
// carrying JSON messages. No ICE servers: phones on one Wi-Fi reach each other by their local
// addresses (D4, design: phone-hosted-play).

const GATHER_MS = 3000;

export class Link {
  /**
   * @param {{onOpen?: (l: Link) => void, onMessage?: (msg: any, l: Link) => void, onClose?: (l: Link) => void}} handlers
   */
  constructor(handlers) {
    this.handlers = handlers;
    this.peerId = null; // set once known (hello, or the relayed offer's sender)
    this.open = false;
    this.closed = false;
    this.channel = null;
    this.pc = new RTCPeerConnection({ iceServers: [] });
    this.pc.onconnectionstatechange = () => {
      const s = this.pc.connectionState;
      if (s === 'failed' || s === 'closed') this.close();
    };
  }

  /** Makes an offer; resolves with the full description once ICE gathering is done. */
  async offer() {
    this.#useChannel(this.pc.createDataChannel('bt', { ordered: true }));
    await this.pc.setLocalDescription(await this.pc.createOffer());
    await this.#gathered();
    return this.pc.localDescription.sdp;
  }

  /** Accepts an offer; resolves with the answer's full description. */
  async answer(sdp) {
    this.pc.ondatachannel = (e) => this.#useChannel(e.channel);
    await this.pc.setRemoteDescription({ type: 'offer', sdp });
    await this.pc.setLocalDescription(await this.pc.createAnswer());
    await this.#gathered();
    return this.pc.localDescription.sdp;
  }

  /** Completes an offer with the other phone's answer. */
  async accept(sdp) {
    await this.pc.setRemoteDescription({ type: 'answer', sdp });
  }

  send(msg) {
    if (this.open && this.channel.readyState === 'open') this.channel.send(JSON.stringify(msg));
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    const wasOpen = this.open;
    this.open = false;
    try {
      this.channel?.close();
      this.pc.close();
    } catch {
      // already gone
    }
    if (wasOpen || this.peerId) this.handlers.onClose?.(this);
  }

  #useChannel(ch) {
    this.channel = ch;
    ch.onopen = () => {
      this.open = true;
      this.handlers.onOpen?.(this);
    };
    ch.onclose = () => this.close();
    ch.onmessage = (e) => {
      let msg;
      try {
        msg = JSON.parse(e.data);
      } catch {
        return;
      }
      this.handlers.onMessage?.(msg, this);
    };
  }

  #gathered() {
    const pc = this.pc;
    if (pc.iceGatheringState === 'complete') return Promise.resolve();
    return new Promise((resolve) => {
      const done = () => {
        pc.removeEventListener('icegatheringstatechange', check);
        clearTimeout(timer);
        resolve();
      };
      const check = () => pc.iceGatheringState === 'complete' && done();
      const timer = setTimeout(done, GATHER_MS);
      pc.addEventListener('icegatheringstatechange', check);
    });
  }
}
