# Proposal

## Why

On 2026-12-17 the owner asked for the game to work without a laptop. One phone should host and the
others join it. If the host leaves, another phone should take over. The owner also chose a public
GitHub repository with GitHub Pages as the game's home. Pages is free and publishes on every push
to `main`.

Today a laptop on the Wi-Fi has to serve the page and run the match. That makes it awkward to
play in a park, and if the laptop goes, the match ends.

**Playable outcome:** friends open the game's GitHub Pages address once, or use it installed and
offline. One phone taps **Host game**, and the others join by scanning QR codes, with no laptop or
internet needed during play. If the host's phone dies or leaves mid-match, the match goes on: the
next phone takes over, with scores and health intact.

## What Changes

- **Phone-hosted matches.** Phones connect directly to each other over the Wi-Fi (WebRTC data
  channels).
  - The hosting phone runs the match rules, as the laptop did.
  - There is no game server anywhere. Connection details are swapped by QR codes: the joiner scans
    the host's code, then the host scans the joiner's reply.
- **Everyone connected to everyone.** After a phone joins, it is linked to every other phone
  automatically, through the host. Everyone keeps a copy of the match state.
- **Host takeover.** When the host's phone disconnects, the longest-present remaining player
  becomes host:
  - The match continues from the last state.
  - Everyone is told who hosts now.
  - The old host can rejoin as a player.
- **Installable and offline.**
  - The game is published to GitHub Pages by a GitHub Actions workflow on every push to `main`,
    after the tests pass.
  - A web app manifest and a service worker let it be added to the home screen and opened with
    no internet.
- **The laptop server is gone** as a way to play. `npm run dev` still serves the files over https
  on the Wi-Fi, so changes can be tried on phones before pushing.
- **At most 8 players**, down from 12, because each phone keeps a link to every other phone.

## Capabilities

### New Capabilities

- `phone-hosting`: hosting, joining by QR, the all-to-all links, host takeover, connection
  failures.
- `installable-app`: published on GitHub Pages, installable, works offline.

### Modified Capabilities

- `match`: at most 8 players. Players are added by the host. Leaving players include a leaving
  host.

### Removed Capabilities

- `local-server`: replaced by `phone-hosting` and `installable-app`.

## Non-goals

- Playing over the internet, or across networks. There are no STUN or TURN servers: phones must be
  on the same Wi-Fi (D4). Guest networks that isolate devices won't work, and the game says so.
- Joining a match that is already running. Players join in the lobby or on the results screen.
- Rejoining automatically after a drop. A phone that drops scans the host's code again, and keeps
  its scores.
- Anti-cheat beyond the existing checks on hit claims (D3).

## Impact

- **Code:**
  - The match rules move from the server to the browser (`public/js/game.js`).
  - New networking modules: signal codes and the peer mesh.
  - New QR showing and scanning.
  - New service worker and manifest.
  - `src/server.js` becomes the dev-only https file server.
- **Dependencies:**
  - Runtime: `jsqr` (Apache-2.0) and `qrcode-generator` (MIT), copied into the page at install.
    `ws` and `qrcode-terminal` are dropped.
  - Dev only: Playwright for the end-to-end match script.
- **Hosting:** GitHub Pages from Actions. The repository is public.
- **Docs:** README, architecture, gameplay, decisions (D4 refined: phones host, no server).
