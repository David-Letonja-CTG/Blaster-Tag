## Why

The owner played the multiplayer and loves it, but joining by QR codes is the weak point: two
scans per player, with both phones side by side. Players can't join from different parts of the
house, and Wi-Fi often doesn't reach every room, so phones on mobile data need to play too. The
owner wants to host, have others see the open games and join one with its code, or tap a link the
host shares, and start as soon as two are in.

## What Changes

- **A game server of its own** (a small Node service) serves the game and its rooms, on the
  owner's VM next to their other services. It never runs match rules: the host's phone still does
  (D3). **BREAKING:** GitHub Pages is turned off.
- **Open games:** an Online play screen, opened from the start screen, lists the games being hosted right now (the host's name, the
  number of players, whether a match is on), on any network.
- **Players leaving:** a match left with one player stops after 10 s, back to the lobby; with
  three or more, the others play on. Players can still join a running match, up to 8.
- **Joining with a code:** each hosted game has a 4-digit code, shown big in the host's lobby.
  Tapping a game in the list asks for its code. **Share** sends a link that opens the game and joins
  with the code.
- **Rooms through the server:** phones talk through the server's relay over the internet instead of
  WebRTC links on one Wi-Fi, so a phone on mobile data plays with one on Wi-Fi. **BREAKING:**
  matches need internet.
- **QR codes removed:** no QR joining, no QR libraries. Scanning your shirt stays.
- **Host takeover stays:** the server tells the room at once when a phone's connection closes, and
  the earliest-seated player takes over as today. A phone whose connection drops reconnects by
  itself and keeps its scores.
- Target practice keeps working offline.

## Non-goals

- Accounts, friends, chat, or a match history on the server.
- Matches between strangers: lists show names and counts only, and joining needs the code.
- Running match rules on the server (D3 stays: the host's phone decides).
- Keeping QR codes as an offline fallback: the owner doesn't need them.
- Deploying from every merge: releases deploy, as for the owner's other game.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `phone-hosting`: hosting, open games, joining with a code or link, the relay, the host leaving,
  reconnecting. QR joining and the all-to-all links are removed.
- `installable-app`: served by the game's own server instead of GitHub Pages; matches need
  internet, practice stays offline.
- `match`: the lobby shows the code and Share; a dropped player comes back by reconnecting.

## Impact

- **Decisions:** D4 (one local network, no server) and D7 (GitHub Pages) are revised.
- **Code:** a new `server/` (static files, the lobby list, the room relay, health); `net/room.js`
  rewritten over one WebSocket; `net/link.js`, `net/signal.js`, `qr.js` and the QR dependencies
  removed; the start screen and lobby in `app.js` and `index.html`.
- **Deploy:** `deploy/` (image, compose, Caddy site, install and smoke test) and a release workflow,
  modelled on the owner's other game; one-time GitHub settings by the owner.
- **Tests:** server unit tests; the e2e runs three phones through a local server.
- **Playable outcome:** the host taps Host game in the kitchen, a friend upstairs on mobile data
  sees "Ana's game · 1 player", types 4821, and they start.
