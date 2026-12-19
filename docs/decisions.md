# Decision Log

Cross-cutting product and architecture decisions. OpenSpec changes may refine them in their
`design.md`; when a decision changes, update the entry here and note the date.

Status values: **Accepted**, **Superseded**, **Deferred**.

---

## D1 — A web app in the phone browser (Accepted, 2026-12-17)

Blaster Tag is a web page, not a store app: players open a link and play. iPhone and Android both
need nothing installed. It is plain JavaScript modules with no framework and no bundler. The game
is small, and every file the browser runs is a file in the repository.

*Alternative considered:* a native or Unity app with ARKit/ARCore. This was rejected for now: it
needs app store releases and a separate build for each platform, and the colour-hit game doesn't
need world tracking.

## D2 — A hit is the target's shirt colour under the crosshair (Accepted, 2026-12-17)

Each player registers one shirt colour, either a preset or scanned with the camera. When a player
fires, their phone reads the circle under the crosshair. If enough of it is one opponent's colour,
measured in HSV with hue tolerance and a saturation floor, the shot hit that opponent. Black,
white and grey shirts are not supported.

*Alternatives considered:*
- **Person detection** (e.g. MediaPipe): this would need a model download and still couldn't tell
  players apart. Deferred, as a possible addition on top of colour.
- **Shared AR space:** this needs native apps (D1). Rejected for now.
- **GPS:** too imprecise to aim with. Rejected.

## D3 — The shooter's phone claims hits; the match authority confirms them (Accepted, 2026-12-17)

Only the shooter's phone sees what its camera sees, so it is the one that says "I hit X". The
match authority keeps health, scores, respawns and the win, and refuses impossible claims: a dead
shooter or target, a target in spawn protection, or hits faster than the minimum gap. This is
fair play among friends, not anti-cheat.

## D4 — Phone-hosted matches, relayed by the game's server (Accepted, 2026-12-17; revised 2026-12-17, 2026-12-19)

A match is played by phones on the same Wi-Fi. Internet play is not a goal: the players must be
in sight of each other anyway.

*Revised 2026-12-17 (change `phone-hosted-play`):*
- **No laptop:** the owner wanted to play without one. One phone hosts and runs the match (D3);
  the others join by scanning QR codes.
- **The links:** phones link directly with WebRTC data channels, with no STUN or TURN servers,
  and everyone is linked to everyone.
- **Host takeover:** if the host leaves, the earliest-joined remaining player takes over from the
  last state.
- **Where the app lives:** the app itself is loaded from GitHub Pages and then works offline (D7).

*Revised 2026-12-19 (change `online-lobbies`):* players found the QR codes awkward: the phones had
to be side by side, and the Wi-Fi often didn't reach the whole house. Now:
- **Open games:** the start screen lists the games being hosted, with no codes. A game is joined
  with its 4-digit code, given out by its players or sent as a link (`?join=1234`).
- **The relay:** every phone keeps one WebSocket to the game's own server (D7), which passes room
  messages along unread. Phones can be on different Wi-Fi or on mobile data. The server never runs
  a rule: the host's phone still runs the match (D3), and host takeover works as before, faster,
  because the server says when a phone has gone.
- **Internet needed for matches:** a match now needs internet on every phone. Target practice still
  works offline.
- **QR codes:** removed, with no fallback; the owner didn't want them.

*Alternatives considered (2026-12-19):*
- **WebRTC with the server only for signalling:** phones on different networks then need TURN
  servers, which is a second service to run and pay for. Relaying the small game messages through
  the server is simpler and works on every network.
- **Codeless joining from the list:** anyone could walk into a stranger's game. A code keeps a
  game among friends.

*Alternatives considered (before 2026-12-19):*
- **A laptop server:** the 0.1 design. Replaced, because it needs a laptop on site.
- **A signalling server on the internet:** rejected. Play would need internet, and the game would
  depend on a server.
- **Bluetooth:** not available to web pages on iPhone.

## D7 — Served from the game's own server; the repository is public (Accepted, 2026-12-17; revised 2026-12-19)

Phones only allow the camera on https pages, so the game needs one real https address. The owner
chose a public repository with GitHub Pages: it is free and publishes on every push to `main`.
Pages for private repositories needs a paid plan.
- **Offline:** a service worker keeps the app, so it opens and plays with no internet after one
  visit.
- **Development:** `npm run dev` serves it over https with a self-signed certificate on the Wi-Fi.

*Alternatives considered:*
- **Cloudflare Pages with a private repository:** needs another account.
- **The owner's own server:** needs work on infrastructure shared with another project.

*Revised 2026-12-19 (change `online-lobbies`):* the rooms need a server (D4), so the game moved to
it. One container serves the game, the open games and the rooms at one https address, on the
owner's VM behind the host stack's Caddy (`docs/hosting.md`).
- **Releases:** publishing a GitHub Release deploys it, after CI passed for its commit. Merging to
  `main` only runs CI.
- **The old address:** GitHub Pages gets one last page that forwards to the new address and a
  service worker that clears the old offline copy.
- **Development:** `npm run dev` runs the same server over https with a self-signed certificate,
  serving `public/` directly.

## D5 — Blasters, not guns (Accepted, 2026-12-17)

The weapon, sounds and effects are sci-fi blasters: beams, neon and synthesized sounds. Nothing
looks like a real firearm. Players point their phones at people in public, and a realistic gun
would scare bystanders. The game also reminds players to play somewhere open and safe.

## D6 — Original or freely licensed art; synthesized sound (Accepted, 2026-12-17; revised 2026-12-17)

All sounds are synthesized in code. Third-party code is only open-source libraries with a
permissive licence, listed in `docs/architecture.md`.

*Revised 2026-12-17 (change `blaster-feel`):* art is drawn in CSS or code, or comes from free
licences such as CC0. The owner chose Kenney's *Blaster Kit* (CC0) for the on-screen blaster.
- **Where it lives:** the source files and their licence stay in `art/source/`. Rendering is
  scripted (`art/render_blaster.py`), and every external asset is listed in
  `docs/architecture.md`.
- **The look:** chosen art must still be a toy sci-fi look (D5).
