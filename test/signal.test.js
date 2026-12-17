import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import qrcode from 'qrcode-generator';
import { fromCode, isCode, toCode } from '../public/js/net/signal.js';

const jsQR = createRequire(import.meta.url)('jsqr');

// Captured from Chromium for a data-channel-only link (addresses kept, keys are throwaway).
const CHROME_OFFER = `v=0
o=- 8704949688861582547 2 IN IP4 127.0.0.1
s=-
t=0 0
a=group:BUNDLE 0
a=extmap-allow-mixed
a=msid-semantic: WMS
m=application 52050 UDP/DTLS/SCTP webrtc-datachannel
c=IN IP4 172.26.240.1
a=candidate:3024465053 1 udp 2122260223 172.26.240.1 52050 typ host generation 0 network-id 1
a=candidate:1342669113 1 udp 2122194687 192.168.1.106 52051 typ host generation 0 network-id 2
a=candidate:3398061573 1 tcp 1518280447 172.26.240.1 9 typ host tcptype active generation 0 network-id 1
a=ice-ufrag:6gZz
a=ice-pwd:dMwoWOZBAYU+L+VEHIkgIyqr
a=ice-options:trickle
a=fingerprint:sha-256 CF:19:42:D7:56:C4:09:89:9B:28:92:D2:13:9C:24:20:D3:5B:B0:23:BD:45:A7:F7:62:68:E3:CE:37:E5:11:F1
a=setup:actpass
a=mid:0
a=sctp-port:5000
a=max-message-size:262144
`.replace(/\n/g, '\r\n');

// Shaped like Firefox's: upper-case UDP, long hex ICE credentials, an mDNS name.
const FIREFOX_ANSWER = `v=0
o=mozilla...THIS_IS_SDPARTA-99.0 1 0 IN IP4 0.0.0.0
s=-
t=0 0
a=fingerprint:sha-256 0A:1B:2C:3D:4E:5F:60:71:82:93:A4:B5:C6:D7:E8:F9:0A:1B:2C:3D:4E:5F:60:71:82:93:A4:B5:C6:D7:E8:F9
a=group:BUNDLE 0
m=application 9 UDP/DTLS/SCTP webrtc-datachannel
c=IN IP4 0.0.0.0
a=candidate:0 1 UDP 2122252543 3f1b2c3d-1111-2222-3333-444455556666.local 49152 typ host
a=candidate:1 1 UDP 2122187007 192.168.1.20 49153 typ host
a=ice-pwd:9fd1a0e5b3c44c7d8e0f1a2b3c4d5e6f
a=ice-ufrag:8c1f0d2e
a=mid:0
a=setup:active
a=sctp-port:5000
`.replace(/\n/g, '\r\n');

test('a Chromium offer becomes a short code and back', () => {
  const code = toCode('offer', CHROME_OFFER);
  assert.ok(code.length < 140, `${code.length} chars: ${code}`);
  assert.ok(isCode(code, 'offer'));
  assert.ok(!isCode(code, 'answer'));
  const { type, sdp } = fromCode(code);
  assert.equal(type, 'offer');
  assert.match(sdp, /^a=ice-ufrag:6gZz\r$/m);
  assert.match(sdp, /^a=ice-pwd:dMwoWOZBAYU\+L\+VEHIkgIyqr\r$/m);
  assert.match(sdp, /^a=fingerprint:sha-256 CF:19:42:D7:56:C4:09:89:9B:28:92:D2:13:9C:24:20:D3:5B:B0:23:BD:45:A7:F7:62:68:E3:CE:37:E5:11:F1\r$/m);
  assert.match(sdp, /^a=setup:actpass\r$/m);
  assert.match(sdp, / 172\.26\.240\.1 52050 typ host/);
  assert.match(sdp, / 192\.168\.1\.106 52051 typ host/);
  assert.doesNotMatch(sdp, /tcp/, 'TCP candidates are left out');
  assert.equal(toCode('offer', sdp), code, 'the rebuilt description gives the same code');
});

test('a Firefox-like answer with an mDNS name survives', () => {
  const { type, sdp } = fromCode(toCode('answer', FIREFOX_ANSWER));
  assert.equal(type, 'answer');
  assert.match(sdp, /3f1b2c3d-1111-2222-3333-444455556666\.local 49152 typ host/);
  assert.match(sdp, /^a=setup:active\r$/m);
  assert.match(sdp, /^a=ice-ufrag:8c1f0d2e\r$/m);
});

test('foreign and damaged codes are refused', () => {
  assert.equal(isCode('https://example.com'), false);
  assert.equal(isCode('BT1~o~x'), false);
  assert.throws(() => fromCode('hello'));
  const code = toCode('offer', CHROME_OFFER);
  assert.throws(() => fromCode(code.replace(/~[^~]+$/, '~nope')));
  assert.throws(() => fromCode(code.replace(/~p~/, '~z~')));
});

test('a code survives being drawn as a QR and read back', () => {
  const code = toCode('offer', CHROME_OFFER);
  const qr = qrcode(0, 'M');
  qr.addData(code, 'Byte');
  qr.make();
  const n = qr.getModuleCount();
  const cell = 4;
  const size = (n + 8) * cell;
  const data = new Uint8ClampedArray(size * size * 4).fill(255);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      if (!qr.isDark(y, x)) continue;
      for (let dy = 0; dy < cell; dy++)
        for (let dx = 0; dx < cell; dx++) {
          const i = (((y + 4) * cell + dy) * size + (x + 4) * cell + dx) * 4;
          data[i] = data[i + 1] = data[i + 2] = 0;
        }
    }
  assert.equal(jsQR(data, size, size)?.data, code);
  assert.ok(n <= 49, `QR version ${(n - 17) / 4} stays small (8 or less)`);
});
