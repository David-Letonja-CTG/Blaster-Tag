# Design

## Decisions relied on

- **D1:** a web app. Phones that are linked directly still run in the browser (WebRTC).
- **D3:** the shooter claims a hit and the authority confirms it. The authority is now the
  hosting phone.
- **D4:** one local network. This is refined here: there are no STUN or TURN servers, only the
  addresses the phones have on the Wi-Fi.

## Who owns what

| State | Owner | Copies |
|---|---|---|
| Name, colour, player id (remembered on the phone) | each phone | sent to the host on joining |
| Camera, aiming, charges, reload | each phone | none |
| The match: phase, health, scores, respawn timers, win | **the host** | every phone keeps the last state the host sent |
| Who is in the mesh, and the seats | the host gives seats (join order). Each phone knows its own open links. | in the state |

## Connecting phones without a server

**The first link, by QR.** Each phone's connection description (SDP) is a few hundred characters.
Most of it is fixed for a data-channel-only connection, so a **signal code** carries only:
- the kind (offer or answer);
- the ICE user fragment and password;
- the DTLS fingerprint (32 bytes, base64url);
- the DTLS role;
- the phone's host candidates, as `address:port`.

For example `BT1~o~ab12~<pwd>~<fp>~p~192.168.1.20:51234`, about 120 characters, which makes a small
QR code that is quick to scan. The receiving phone rebuilds a full SDP from a fixed template. ICE
is gathered completely before the code is shown, so there is no trickle and no further exchange.

- **No ICE servers:** `iceServers: []`. On one Wi-Fi, host candidates are enough.
- **Hidden addresses:** browsers hide local addresses behind random `*.local` names, unless the page
  has camera permission. The host and joiner both open the camera before making a code: the joiner
  to scan, the host to scan the reply. So real addresses are usual. `.local` names are still
  carried, as a fallback where the network resolves them.
- **Fallback for testing:** in `?debug`, the code can be read and passed as text, so the end-to-end
  script needs no camera.

**The flow:**
1. The host taps **Add player**. A fresh connection makes an offer, and its code is shown as a QR.
2. The joiner taps **Join game** and scans that QR. Their phone makes the answer and shows it as a
   QR.
3. The host taps **Scan reply** and scans it. The link opens.
4. The joiner sends `hello` (id, name, colour). The host adds them and sends the state to everyone.

If no link opens within 15 s of the host scanning the reply, the host's phone says: "Couldn't
connect. Are both phones on the same Wi-Fi? Guest Wi-Fi often blocks this." The joiner can't see
the host scan, so it says the same after waiting 45 s. Each **Add player** makes a new offer; one
offer is good for one joiner.

**Other links, through the host.** The state lists every player and seat. When a phone sees a player
it has no open link to, the one with the **higher seat** sends that player an offer. The offer goes
through the host as a `sig` message carrying the full SDP, with no QR, and the answer comes back
the same way. A failed attempt is retried after 10 s.

## Messages (JSON over one reliable, ordered data channel per link)

| From → to | Message |
|---|---|
| joiner → host | `hello {id, name, color}` |
| player → host | `hello` again (a new name or shirt, or rejoining after a takeover), `start {killsToWin}`, `lobby`, `hit {target}`, `shot` |
| host → joiner | `welcome {host}`, or `full` |
| host → all | `state`, which carries `host` (on every change, and at least once a second as a heartbeat), `hit` event, `shot` event, `moved {host}` (when this host steps down) |
| any → host → any | `sig {to, from, sdp}` relayed |

The host also takes its own actions, through the same handler, without sending anything.

## Host takeover

- **Noticing the host is gone:** a player treats the host as gone when its link closes or fails, or
  when nothing has come from it for 4 s, which is four missed heartbeats.
- **Choosing the new host:** each player then chooses from the last state's connected players,
  minus the old host, keeping those it has an open link to, plus itself. The new host is the one
  with the lowest seat. Everyone has the same state and the same seats, so they normally choose
  the same phone.
- **The new host:**
  - It rebuilds the match from the last state. Timers are carried as time remaining, so the phones'
    clocks don't matter.
  - It marks the old host, and anyone it has no link to, as left.
  - It sends `host` and the state.
- **Two claims at once:** if two phones claim the host role, the one with the lower seat wins and
  the other steps down.
- **The old host coming back:** if the old host's links come back and it sees a state from the new
  host that marks it as left, it becomes a player and says `hello` again. Its id keeps its scores.

## The match rules move to the browser

`src/game.js` moves unchanged to `public/js/game.js`. It gets `seat`, a cap of 8 players, and a
**restore from state**, so that a new host can rebuild the match. The rules and their tests stay as
they are.

## Installable and offline

- **The manifest:** `manifest.webmanifest` with an SVG icon and PNG icons rendered from it.
  Standalone display, portrait orientation.
- **The service worker:**
  - It caches every app file on install. The cache name carries the build's version, written by
    `npm run build`.
  - It serves files from the cache first and refreshes them in the background, so the next start
    gets a new release.
- **Publishing:** `.github/workflows/pages.yml` runs `npm ci`, `npm test` and `npm run build`, then
  deploys `dist/` to GitHub Pages on every push to `main`.
- **Paths:** all paths are relative, because Pages serves the game under `/Blaster-Tag/`.

## The laptop server

`src/server.js` keeps only the https file server with its own certificate and LAN address, as
`npm run dev`. It runs no match and no WebSocket.

## Risks

- **iPhone Safari and the rebuilt SDP.** Safari is strict about SDP. The template follows what
  Safari itself produces for data channels, but it must be tried on a real iPhone.
- **Networks that isolate devices** (guest, hotel, some mesh Wi-Fi): no link can open. The game
  says so, and there is nothing else we can do without a server.
- **A host in the background.** A host whose phone locks or switches apps may lose its links, and
  the host role moves on. The game asks the host to keep the screen on, and the wake lock helps.
