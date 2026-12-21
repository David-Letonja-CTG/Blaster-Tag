# Architecture

Blaster Tag is a web app: plain JavaScript modules, no framework, no bundler (D1). Its own small
server serves it, lists the open games and relays each game's messages (D4, D7). The server reads
none of them: one phone hosts the match and runs the rules (D3), and the others keep its last state.

```mermaid
flowchart TB
  subgraph server["The game's server (one container)"]
    files["the game's files"]
    list["/api/lobbies<br/>open games: name, players, playing, colours worn"]
    rooms["/rooms WebSocket<br/>rooms by 4-digit code, relayed unread"]
  end
  ana["Ana · host<br/>runs Game, sends state"]
  bor["Bor · Wi-Fi upstairs<br/>keeps the last state"]
  cid["Cid · mobile data<br/>keeps the last state"]
  ana <-->|WebSocket| rooms
  bor <-->|WebSocket| rooms
  cid <-->|WebSocket| rooms
  bor -. "Online play screen, every 5 s" .-> list
```

Every phone keeps one WebSocket to the server, whatever its network. If the host goes, the phone
with the earliest seat takes over (see [Host takeover](#host-takeover)). Target practice never
talks to the server, and the installed app opens offline.

## Files

| Path | What it does |
|---|---|
| `public/index.html`, `style.css` | All screens, as sections shown one at a time. The style's last part is the look (spec `look`): the menus' neon grid, cut corners, the match visor. Over the camera only transforms and opacity animate, and `prefers-reduced-motion` stops decorative motion. |
| `public/js/app.js` | Screens, camera, firing, HUD, the Online play screen (open games, codes) and sharing |
| `public/js/color.js` | Shirt-colour detection: the pixels under the crosshair, in HSV (D2) |
| `public/js/game.js` | The match rules: pure, with no network and no timers. It runs on the host. |
| `public/js/net/relay.js` | The WebSocket to the server: open or enter a room, send to one player or all, reconnect and re-enter |
| `public/js/net/room.js` | Hosting, joining, heartbeats, host takeover, over the relay |
| `public/js/sound.js` | Synthesized sounds (D6) |
| `public/js/compass.js` | The camera's compass heading, the direction toward a shooter, and the practice view (turn and tilt from the gyroscope) |
| `public/js/practice.js` | Target practice rules: `Drill` (drones, sway, aim, hits, timer, score); pure |
| `public/img/blaster.png`, `blaster.json` | The on-screen blaster and its muzzle position, rendered by `art/render_blaster.py` |
| `art/` | Blender render script, and the source model with its licence (`art/source/`) |
| `public/sw.js`, `manifest.webmanifest`, `icons/` | Installable and offline |
| `server/rooms.js` | The rooms: codes, members, relaying, limits, the open games list. Pure, with no sockets |
| `server/index.mjs` | The server: files, `/health`, `/api/lobbies`, the `/rooms` WebSocket (origin check, rate limit, pings) |
| `server/cert.mjs` | The development certificate for the Wi-Fi's addresses (`npm run dev`) |
| `deploy/` | The image, compose file, Caddy site, install script and smoke test (`docs/hosting.md`) |
| `scripts/` | `build`, `e2e`, `icons`, and `media/` (the gameplay videos) |
| `test/` | Node unit tests (`node --test`) |

## Who owns what

| State | Owner |
|---|---|
| Name, shirt colour, player id | each phone (`localStorage`) |
| Camera, aiming, charges, reload | each phone |
| The match (phase, health, scores, timers, win) | the host's `Game`. Every phone keeps the last `state`. |
| Seats (join order) | the host gives them. They decide the next host. |
| Rooms: code, members, open or playing | the server, in memory only. A restart ends every room. |

## Joining

```mermaid
sequenceDiagram
  participant H as Host phone
  participant S as Server
  participant J as Joining phone
  H->>S: open (id, name)
  S->>H: opened: code 4821
  J->>S: GET /api/lobbies
  S->>J: Ana's game · 1 player (no code)
  Note over H,J: Ana says the code, or Shares a link ?join=4821
  J->>S: enter 4821
  S->>J: entered (the members)
  S->>H: here: J
  J->>H: hello (name, shirt colour), relayed
  H->>J: welcome, then the state
  H->>S: status (name, playing): for the list
```

- **Codes:** 4 digits, unique among open rooms, chosen by the server. A room lives while it has a
  member, and 60 s after its last one leaves, so a host can come back to it.
- **The list** shows each room's host name, its player count, whether a match is on, and the hues
  of the shirts worn (from the host's `status`), so a phone can mark games where its colour is
  taken. Never the code.
- **Each colour once:** the host's `Game.join` refuses a new player whose shirt is within 20° of
  hue of one in the game, and answers `taken`.
- **Wrong codes:** 20 a minute from one address, then `busy` for the rest of the minute.
- **Limits:** 8 players a room, 200 rooms, 30 listed, 16 KB a message, 60 messages a second.
- **Messages** are the same as between phones before: `hello`, `welcome`, `state`, `hit`,
  `shot`, `start`, `lobby`, `moved`. The server only wraps them: `to` (one id or everyone)
  becomes `from` on the other side. It also says `here` and `gone` as phones come and go.
- **Reconnecting:** a dropped socket retries after 0.5, 1, 2, 3, then every 5 s, and enters its
  room again with the code. The same id replaces its old connection, so nobody is counted twice.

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
  silent["The server says the host is gone,<br/>or no state from it for 4 s"] --> choose["chooseHost: the lowest seat among<br/>the room's members, and me"]
  choose -->|another player| wait["Wait for that player's state"]
  choose -->|me| restore["Game.restore from the last state,<br/>mark unreachable players as left,<br/>send the state"]
  restore --> rival["Another host's state arrives"]
  rival --> left{"Does it mark<br/>me as left?"}
  left -->|yes| down["Step down,<br/>tell my players: moved"]
  left -->|no| seat{"Is its seat earlier, and<br/>did I not take over from it?"}
  seat -->|yes| down
  seat -->|no| stay["Stay host,<br/>send it my state"]
```

The host sends `state` on every change and at least once a second. When the server says the
host's socket is `gone`, or nothing has come from the host for 4 s, a player chooses the next
host: the lowest seat among the room's members, including itself (`chooseHost`). The chosen phone
rebuilds the match from the last state with `Game.restore`, marks players who are not in the room
as left, and sends its state. The room keeps its code. Rival hosts
settle it between themselves:
- A host that another host marks as left steps down.
- Otherwise the earlier seat wins, unless that host already took over from the other.

A host that steps down tells its players where the match `moved`.

## Tests

- `npm test`:
  - the match rules and colour detection, including a match stopping when one player is left;
  - the rooms (`test/rooms.test.js`): codes, wrong codes, limits, the list, relaying, and real
    `Room`s over fake sockets: joining, the heading passed on, the host leaving, a reconnect;
  - the takeover choice;
  - the compass and view maths;
  - target practice: placement, hits, timer, and the drones firing back.
- `npm run e2e`: four headless Chromium "phones" with fake cameras, through the server started
  in development mode.
  - **Camera screens:** their buttons sit at the bottom and work.
  - **Practice:** one phone practises alone: drones, a destroyed drone, a drone firing back, the
    edge arrow, and the results.
  - **Joining:** the open games list, empty and then with the host's game; a wrong code; joining
    with the code, and with a shared `?join=` link.
  - **A match:** the tests check the blaster, the target tag, the health number and the damage arc.
  - **Late joining:** a fourth phone sees "match on" in the list and joins the running match,
    waiting to respawn.
  - **Takeover:** the host is closed mid-match, and the match goes on under the next host.
  - **Players leaving:** of three, one leaves and two play on; then one of the last two leaves, the
    other sees the countdown, and the match stops back to the lobby after 10 s.
  - **Screenshots:** with `SHOTS=dir`, it saves them of every screen.

## Publishing

`.github/workflows/ci.yml` runs the tests and the e2e on every push and pull request, and builds
and smoke-tests the server's image. Publishing a GitHub Release deploys it (`deploy.yml`; see
[hosting](hosting.md)). The build writes the version into the service worker's cache name, so
phones pick up a release on a later start. The service worker never caches `/api/` or `/health`.

## Zoom

The zoom is digital and lives only on the phone: no message, rule or host knows about it.
- **In a match:** the camera picture is scaled with a CSS transform around the screen's centre
  (`--zoom`). `readBox` maps the crosshair through the video's box on screen, so at 2× the
  crosshair reads half as much of the camera picture, and a far shirt fills more of it.
- **In practice:** `degPerPx` is divided by the zoom, the drones are drawn bigger by the same
  factor, and the aim radius in degrees shrinks with it.
- **Not the camera's own zoom:** iPhone Safari does not offer it, and phones differ in range.

## Where a hit came from

Each hit claim carries the shooter's compass heading (`dir`), the way the rear camera faces. The
host passes it on with the hit event, and no rule uses it. The hit phone turns
`dir + 180 − its own heading` into an arc at the screen's edge.
- **Android:** the heading comes from `deviceorientationabsolute`, using the W3C rear-camera
  formula.
- **iPhone:** it comes from `webkitCompassHeading`, after a motion permission asked for on the
  Host or Join tap.
- **Accuracy:** compasses are rough (15–30°), so the arc is 90° wide.

## Target practice

There is no room and no host. `Drill` owns the round, and `app.js` draws it on the match screen.
- **Drawing:** each drone has a turn and tilt direction. It is placed on screen at
  `(wrap180(yaw − viewYaw), pitch − viewPitch) / degPerPx` around the crosshair, where
  `degPerPx = 60° / screen height / zoom`.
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
  - **far:** the same player across a long open room, about 15 m away, stepping a little: too
    small to lock at 1×.
  - **practice:** the camera turns between three spots in the empty room and rests on each.
- **A match:** Ana (blue) hosts, and Bor (red) joins with the code, through the server. Ana's camera sees the match footage,
  so her colour detection really finds the red shirt. A script taps whenever her crosshair locks
  on, with the odd hurried miss. Bor's compass heading follows his camera, so his damage arc turns
  with it.
- **A far shot:** Ana sees the far footage. Three shots at 1× miss, she zooms to 2×, and the script
  fires on lock until Bor is eliminated.
- **Practice:** the view is set from the footage's track on every frame, so the drones stay put in
  the room as the camera turns. Each new drone is moved onto a free resting spot, where the camera
  will come to it.
- **Recording:** a CDP screencast, resampled to 30 fps. Blender's built-in FFmpeg writes the
  MP4s. The WebP clips (match, zoom, practice) are 10 s at 12 fps, encoded by Chromium's
  canvas and joined into one animated WebP by `make.mjs`.
- **Rendering:** the footage takes about 5 minutes on a GTX 1660, and it is reused while
  `media-out/footage/` exists. Delete that folder after changing `room.py`.
- **One clip:** `CLIPS=far` (or `match`, `practice`, comma-separated) records only those.

## The blaster picture

`blender -b -P art/render_blaster.py` (Blender 4.5) renders Kenney's `blaster-a` from a
first-person eye into `public/img/blaster.png`, a transparent 900×900 picture. It writes the
muzzle's position in the picture to `blaster.json`. The page places the picture at the lower
right; recoil and the reload dip are CSS transforms.

## Third-party code and art

| Library | Licence | Used for |
|---|---|---|
| `ws` | MIT | the server's WebSockets |
| `selfsigned` (dev only) | MIT | the development certificate |
| `playwright` (dev only) | Apache-2.0 | the e2e match and icon rendering |
| Kenney *Blaster Kit* 2.1, `blaster-a` (art) | CC0 | the on-screen blaster (`art/source/`) |
