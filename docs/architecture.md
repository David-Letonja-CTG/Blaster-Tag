# Architecture

Blaster Tag is a static web app: plain JavaScript modules, no framework, no bundler (D1). GitHub
Pages publishes it, and after one visit it runs offline. During play there is no server: phones on
one Wi-Fi link directly with WebRTC data channels, and one of them hosts the match (D3, D4).

```mermaid
flowchart TB
  pages["GitHub Pages<br/>only to load or update the app"]
  subgraph wifi["One Wi-Fi · no internet needed during play"]
    ana["Ana · host<br/>runs Game, sends state"]
    bor["Bor<br/>keeps the last state"]
    cid["Cid<br/>keeps the last state"]
    ana <-->|WebRTC| bor
    ana <-->|WebRTC| cid
    bor <-->|WebRTC| cid
  end
  pages -. "https: first visit and updates" .-> wifi
```

Every phone links to every other. If the host goes silent, the phone with the earliest seat takes
over (see [Host takeover](#host-takeover)).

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
| `scripts/` | `build`, `dev-server` (https on the Wi-Fi), `e2e`, `icons`, `vendor`, and `media/` (the gameplay videos) |
| `test/` | Node unit tests (`node --test`) |

## Who owns what

| State | Owner |
|---|---|
| Name, shirt colour, player id | each phone (`localStorage`) |
| Camera, aiming, charges, reload | each phone |
| The match (phase, health, scores, timers, win) | the host's `Game`. Every phone keeps the last `state`. |
| Seats (join order) | the host gives them. They decide the next host. |

## Joining

```mermaid
sequenceDiagram
  participant H as Host phone
  participant J as Joining phone
  H->>H: make an offer, wait for ICE (camera on)
  H-->>J: QR code: the offer (about 120 characters)
  J->>J: rebuild the full description, answer
  J-->>H: QR code: the answer
  H->>J: the data channel opens
  J->>H: hello (name, shirt colour)
  H->>J: welcome, then the state
  Note over H,J: Other players link to the new one through the host (sig messages), with no QR.
```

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

## A hit

The shooter's phone only claims a hit. The host decides, and everyone hears the result.

```mermaid
sequenceDiagram
  participant S as Shooter
  participant H as Host (Game)
  participant T as Target
  participant O as Other players
  S->>S: the crosshair sees the target's shirt colour, a faint marker
  S->>H: hit claim: target, compass heading (dir)
  H->>H: Game.hit checks the gap between hits, protection and health
  alt accepted
    H->>S: hit event, then the state
    H->>T: hit event, then the state
    H->>O: hit event, then the state
    S->>S: full marker and −25
    T->>T: red flash, vibration, arc toward the shooter from dir
  else refused (spawn protection, too soon)
    Note over S: only the faint marker stays
  end
```

## Host takeover

```mermaid
flowchart TD
  silent["No state from the host for 4 s,<br/>or its link closed"] --> choose["chooseHost: the lowest seat among<br/>the players I can reach, and me"]
  choose -->|another player| wait["Wait for that player's state"]
  choose -->|me| restore["Game.restore from the last state,<br/>mark unreachable players as left,<br/>send the state"]
  restore --> rival["Another host's state arrives"]
  rival --> left{"Does it mark<br/>me as left?"}
  left -->|yes| down["Step down,<br/>tell my players: moved"]
  left -->|no| seat{"Is its seat earlier, and<br/>did I not take over from it?"}
  seat -->|yes| down
  seat -->|no| stay["Stay host,<br/>send it my state"]
```

The host sends `state` on every change and at least once a second. A player who hears nothing for
4 s, or whose link to the host closes, chooses the next host: the lowest seat among the players it
can still reach, including itself (`chooseHost`). The chosen phone rebuilds the match from the last
state with `Game.restore`, marks the unreachable players as left, and sends its state. Rival hosts
settle it between themselves:
- A host that another host marks as left steps down.
- Otherwise the earlier seat wins, unless that host already took over from the other.

A host that steps down tells its players where the match `moved`.

## Tests

- `npm test`:
  - the match rules, colour detection, and signal codes (with a QR encode and decode);
  - the takeover choice, and the host passing on the shooter's heading;
  - the compass and view maths;
  - target practice: placement, hits, timer, and the drones firing back.
- `npm run e2e`: three headless Chromium "phones" with fake cameras.
  - **Camera screens:** their buttons sit at the bottom and work.
  - **Practice:** one phone practises alone: drones, a destroyed drone, a drone firing back, the
    edge arrow, and the results.
  - **A match:** the phones host and join, with the codes passed as text through `?debug`, and
    play. The tests check the blaster, the target tag, the health number and the damage arc.
  - **Takeover:** the host is closed mid-match, and the match goes on under the next host.
  - **Screenshots:** with `SHOTS=dir`, it saves them of every screen and plays a match to the
    end for the results.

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

`Drill.tick` runs the drones' attacks and returns events (`charge`, `shot`, `up`) for the screen:

```mermaid
stateDiagram-v2
  [*] --> Waiting: round starts (no attack for 3 s)
  Waiting --> Charging: gap over (3.5–6 s), one drone picked
  Charging --> Waiting: drone destroyed, its shot stopped
  Charging --> Waiting: it fires, the player loses 25
  Charging --> Down: it fires, the player is at 0
  Down --> Waiting: 3 s later, back at 100
  Waiting --> [*]: 60 s up
```

## Gameplay videos

`BLENDER=path/to/blender node scripts/media/make.mjs` makes the README's clips. Nothing in it is
faked inside the game: the real game runs, and only its camera and the player's hands are
simulated.

```mermaid
flowchart LR
  room["room.py (Blender)<br/>a living room: the camera's footage,<br/>and its turn and tilt per frame"]
  play["make.mjs (Playwright)<br/>headless phones play a match<br/>and a practice round"]
  out["media-out/*.mp4 (full, not committed)<br/>docs/media/*.webp (README clips)"]
  room -- "y4m: Chromium's fake camera" --> play
  play -- "screen recordings" --> out
```

- **The footage:** `room.py` renders 12 s loops at 30 fps, with a 60° vertical field of view like
  the practice view.
  - **match:** a player in a red shirt steps side to side and ducks once. The camera follows them
    a little late, with some hand shake.
  - **practice:** the camera turns between three spots in the empty room and rests on each.
- **A match:** Ana (blue) hosts, and Bor (red) joins by codes. Ana's camera sees the match footage,
  so her colour detection really finds the red shirt. A script taps whenever her crosshair locks
  on, with the odd hurried miss. Bor's compass heading follows his camera, so his damage arc turns
  with it.
- **Practice:** the view is set from the footage's track on every frame, so the drones stay put in
  the room as the camera turns. Each new drone is moved onto a free resting spot, where the camera
  will come to it.
- **Recording:** a CDP screencast, resampled to 30 fps. Blender's built-in FFmpeg writes the
  MP4s. The WebP clips are 10 s at 12 fps, encoded by Chromium's canvas and joined into one
  animated WebP by `make.mjs`.
- **Rendering:** the footage takes about 5 minutes on a GTX 1660, and it is reused while
  `media-out/footage/` exists. Delete that folder after changing `room.py`.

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
