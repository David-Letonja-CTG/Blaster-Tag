# Architecture

Blaster Tag is a static web app: plain JavaScript modules, no framework, no bundler (D1). GitHub
Pages publishes it, and after one visit it runs offline. During play there is no server: phones on
one Wi-Fi link directly with WebRTC data channels, and one of them hosts the match (D3, D4).

```
              GitHub Pages (only to load or update the app)
                          │ https
     ┌────────────────────┼────────────────────┐
     ▼                    ▼                    ▼
 ┌────────┐  WebRTC  ┌────────┐  WebRTC  ┌────────┐
 │ Ana    │◄────────►│ Bor    │◄────────►│ Cid    │     same Wi-Fi,
 │ (host) │◄──────────────────────────────►│        │     no internet needed
 └────────┘          └────────┘          └────────┘
  runs Game            keeps the last state; the earliest seat
  sends state          takes over if the host goes silent
```

## Files

| Path | What it does |
|---|---|
| `public/index.html`, `style.css` | All screens, as sections shown one at a time |
| `public/js/app.js` | Screens, camera, firing, HUD, the joining flow |
| `public/js/color.js` | Shirt-colour detection: the pixels under the crosshair, in HSV (D2) |
| `public/js/game.js` | The match rules: pure, with no network and no timers. It runs on the host. |
| `public/js/net/signal.js` | Connection descriptions as short codes for QR, and back |
| `public/js/net/link.js` | One WebRTC link with one JSON data channel |
| `public/js/net/room.js` | Hosting, joining, the all-to-all links, heartbeats, host takeover |
| `public/js/qr.js` | Drawing a QR code, and scanning QR codes from the camera |
| `public/js/sound.js` | Synthesized sounds (D6) |
| `public/sw.js`, `manifest.webmanifest`, `icons/` | Installable and offline |
| `public/vendor/` | QR libraries copied from `node_modules` on install (not committed) |
| `scripts/` | `build`, `dev-server` (https on the Wi-Fi), `e2e`, `icons`, `vendor` |
| `test/` | Node unit tests (`node --test`) |

## Who owns what

| State | Owner |
|---|---|
| Name, shirt colour, player id | each phone (`localStorage`) |
| Camera, aiming, charges, reload | each phone |
| The match (phase, health, scores, timers, win) | the host's `Game`. Every phone keeps the last `state`. |
| Seats (join order) | the host gives them. They decide the next host. |

## Joining

1. The host makes a WebRTC offer. `signal.js` squeezes it into a code of about 120 characters,
   shown as a QR.
2. The joiner scans it, rebuilds the full description, answers, and shows the answer's code.
3. The host scans the answer, and the link opens. The joiner says `hello`; the host replies
   `welcome` and sends the state.

ICE gathering finishes before a code is shown, and there are no ICE servers. Browsers only reveal
the phone's real Wi-Fi address while the camera is allowed, so a phone always has its camera on
while it makes a code.

Players without a link to each other negotiate one through the host (`sig` messages, no QR). The
player with the later seat makes the offer.

## Host takeover

The host sends `state` on every change and at least once a second. A player who hears nothing for
4 s, or whose link to the host closes, chooses the next host: the lowest seat among the players it
can still reach, including itself (`chooseHost`). The chosen phone rebuilds the match from the last
state with `Game.restore`, marks the unreachable players as left, and sends its state. Rival hosts
settle it between themselves:
- A host that another host marks as left steps down.
- Otherwise the earlier seat wins, unless that host already took over from the other.

A host that steps down tells its players where the match `moved`.

## Tests

- `npm test`: the match rules, colour detection, signal codes (with a QR encode and decode), and
  the takeover choice.
- `npm run e2e`: three headless Chromium "phones" with fake cameras.
  - They host and join (the codes are passed as text with `?debug`) and play.
  - The host is closed mid-match, and the test checks the match goes on under the next host.

## Publishing

`.github/workflows/pages.yml` runs the tests and the e2e on every push and pull request. On `main`
it also builds `dist/` and publishes it to GitHub Pages. The build writes its version into the
service worker's cache name, so phones pick up a release on a later start.

## Third-party code

| Library | Licence | Used for |
|---|---|---|
| `jsqr` | Apache-2.0 | reading QR codes from the camera |
| `qrcode-generator` | MIT | drawing QR codes |
| `selfsigned` (dev only) | MIT | the dev server's certificate |
| `playwright` (dev only) | Apache-2.0 | the e2e match and icon rendering |
