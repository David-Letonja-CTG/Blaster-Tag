// Signal codes: a phone's WebRTC connection description, squeezed into a short text that fits a
// small, quick-to-scan QR code (spec: phone-hosting / joining by QR codes).
//
// A data-channel-only description is mostly fixed text. A code keeps only what varies: the ICE
// user fragment and password, the DTLS fingerprint and role, the media id and the UDP host
// candidates. `toSdp` rebuilds a full description from a template. ICE is gathered completely
// before a code is made, so one code each way is enough.
//
//   BT1~o~<ufrag>~<pwd>~<fingerprint, base64url>~<setup p|a|s>~<mid>~<addr:port,addr:port>

const PREFIX = 'BT1';
const SEP = '~';
const SETUP = { actpass: 'p', active: 'a', passive: 's' };
const SETUP_BACK = { p: 'actpass', a: 'active', s: 'passive' };
const MAX_CANDIDATES = 4;

/** @param {'offer'|'answer'} type  @param {string} sdp  @returns {string} */
export function toCode(type, sdp) {
  const line = (name) => sdp.match(new RegExp(`^a=${name}:(.*)$`, 'm'))?.[1]?.trim();
  const ufrag = line('ice-ufrag');
  const pwd = line('ice-pwd');
  const fp = line('fingerprint')?.match(/^sha-256 ([0-9A-Fa-f:]+)$/)?.[1];
  const setup = SETUP[line('setup')];
  const mid = line('mid') ?? '0';
  if (!ufrag || !pwd || !fp || !setup) throw new Error('Unexpected connection description');

  const candidates = [];
  for (const m of sdp.matchAll(/^a=candidate:\S+ 1 udp \d+ (\S+) (\d+) typ host/gim)) {
    const addr = m[1].includes(':') ? `[${m[1]}]` : m[1];
    const c = `${addr}:${m[2]}`;
    if (!candidates.includes(c)) candidates.push(c);
  }
  if (!candidates.length) throw new Error('No local network address');

  return [
    PREFIX,
    type === 'offer' ? 'o' : 'a',
    ufrag,
    pwd,
    hexToB64url(fp),
    setup,
    mid,
    candidates.slice(0, MAX_CANDIDATES).join(','),
  ].join(SEP);
}

/** Whether a scanned text is a Blaster Tag code at all (of the given kind, if given). */
export function isCode(text, kind) {
  const parts = String(text).split(SEP);
  if (parts.length !== 8 || parts[0] !== PREFIX) return false;
  if (kind && parts[1] !== (kind === 'offer' ? 'o' : 'a')) return false;
  return true;
}

/** @returns {{type: 'offer'|'answer', sdp: string}} */
export function fromCode(code) {
  if (!isCode(code)) throw new Error('Not a Blaster Tag code');
  const [, kind, ufrag, pwd, fp64, setup, mid, cands] = code.split(SEP);
  const fp = b64urlToHex(fp64);
  if (!/^[\w+/]+$/.test(ufrag) || !/^[\w+/]+$/.test(pwd) || fp.length !== 95 || !SETUP_BACK[setup]) {
    throw new Error('Damaged Blaster Tag code');
  }
  const candidates = cands.split(',').map((c, i) => {
    const at = c.lastIndexOf(':');
    const addr = c.slice(0, at).replace(/^\[|\]$/g, '');
    const port = Number(c.slice(at + 1));
    if (!addr || !Number.isInteger(port) || port <= 0 || port > 65535) {
      throw new Error('Damaged Blaster Tag code');
    }
    // Earlier candidates were the phone's own preference: keep their order by priority.
    return `a=candidate:${i + 1} 1 udp ${2122260223 - i * 65536} ${addr} ${port} typ host`;
  });
  const session = String(Math.floor(Math.random() * 1e15) + 1e15);
  const sdp =
    [
      'v=0',
      `o=- ${session} 2 IN IP4 127.0.0.1`,
      's=-',
      't=0 0',
      `a=group:BUNDLE ${mid}`,
      'a=msid-semantic: WMS',
      'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
      'c=IN IP4 0.0.0.0',
      ...candidates,
      `a=ice-ufrag:${ufrag}`,
      `a=ice-pwd:${pwd}`,
      'a=ice-options:trickle',
      `a=fingerprint:sha-256 ${fp}`,
      `a=setup:${SETUP_BACK[setup]}`,
      `a=mid:${mid}`,
      'a=sctp-port:5000',
      'a=max-message-size:262144',
    ].join('\r\n') + '\r\n';
  return { type: kind === 'o' ? 'offer' : 'answer', sdp };
}

function hexToB64url(hex) {
  const bytes = hex.split(':').map((h) => parseInt(h, 16));
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64urlToHex(s) {
  try {
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
    return [...bin].map((c) => c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')).join(':');
  } catch {
    return '';
  }
}
