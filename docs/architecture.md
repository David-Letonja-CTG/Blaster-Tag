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
| `public/index.html`, `style.css` | All screens, as sections shown one at a time. The style's last part is the look (spec `look`): the menus' neon grid, cut corners, the match visor. Over the camera only transforms and opacity animate, and `prefers-reduced-motion` stops decorative motion. |
| `public/js/app.js` | Screens, camera, firing, HUD, the joining flow |
| `public/js/color.js` | Shirt-colour detection: the pixels under the crosshair, in HSV (D2) |
| `public/js/game.js` | The match rules: pure, with no network and no timers. It runs on the host. |
| `public/js/net/signal.js` | Connection descriptions as short codes for QR, and back |
| `public/js/net/link.js` | One WebRTC link with one JSON data channel |
| `public/js/net/room.js` | Hosting, joining, the all-to-all links, heartbeats, host takeover |
| `public/js/qr.js` | Drawing a QR code, and scanning QR codes from the camera |
| `public/js/sound.js` | Synthesized sounds (D6) |
| `public/js/compass.js` | The camera's compass heading, the direction toward a shooter, and the practice view (turn and tilt from the gyroscope) |
| `public/js/practice.js` | Target practice rules: `Drill` (drones, sway, aim, hits, timer, score); pure |
| `public/img/blaster.png`, `blaster.json` | The on-screen blaster and its muzzle position, rendered by `art/render_blaster.py` |
| `art/` | Blender render script, and the source model with its licence (`art/source/`) |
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

## Where a hit came from

Each hit claim carries the shooter's compass heading (`dir`), the way the rear camera faces. The
host passes it on with the hit event, and no rule uses it. The hit phone turns
`dir + 180 − its own heading` into an arc at the screen's edge.
- **Android:** the heading comes from `deviceorientationabsolute`, using the W3C rear-camera
  formula.
- **iPhone:** it comes from `webkitCompassHeading`, after a motion permission asked for on the
  Host/Join tap.
- **Accuracy:** compasses are rough (15–30°), so the arc is 90° wide.

## Target practice

There is no room and no host. `Drill` owns the round, and `app.js` draws it on the match screen.
- **Drawing:** each drone has a turn and tilt direction. It is placed on screen at
  `(wrap180(yaw − viewYaw), pitch − viewPitch) / degPerPx` around the crosshair, where
  `degPerPx = 60° / screen height`.
- **The view:** it comes from the plain `deviceorientation` event. On Android its `alpha` is the
  gyroscope's, relative to where the phone started, so it is smooth and needs no north.
- **Without readings at the start,** the round is placed in front of the screen at a fixed view.
- **Best score:** kept in `localStorage` (`bt.practiceBest`).

## The blaster picture

`blender -b -P art/render_blaster.py` (Blender 4.5) renders Kenney's `blaster-a` from a
first-person eye into `public/img/blaster.png`, a transparent 900×900 picture. It writes the
muzzle's position in the picture to `blaster.json`. The page places the picture at the lower
right; recoil and the reload dip are CSS transforms.

## Third-party code and art

| Library | Licence | Used for |
|---|---|---|
| `jsqr` | Apache-2.0 | reading QR codes from the camera |
| `qrcode-generator` | MIT | drawing QR codes |
| `selfsigned` (dev only) | MIT | the dev server's certificate |
| `playwright` (dev only) | Apache-2.0 | the e2e match and icon rendering |
| Kenney *Blaster Kit* 2.1, `blaster-a` (art) | CC0 | the on-screen blaster (`art/source/`) |
