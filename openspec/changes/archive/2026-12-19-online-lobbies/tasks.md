## 1. The server

- [x] 1.1 `server/rooms.js`: the pure room registry (codes, members, relay targets, status, limits, 60 s empty grace), with unit tests
- [x] 1.2 `server/index.mjs`: static files, `/api/lobbies`, `/health`, the `/rooms` WebSocket (origins, message size and rate limits); `--dev` for https on the Wi-Fi
- [x] 1.3 npm scripts: `dev`, `start`; `ws` dependency; the old dev server removed

## 2. The phones

- [x] 2.1 `net/relay.js`: one WebSocket with reconnect; `net/room.js` over it (host takeover on `gone`, reconnect re-enter); link, signal, QR code and libraries removed
- [x] 2.2 Start screen: name, shirt, Online play, Target practice; the Online play screen: Host game, open games list (refresh, empty and offline states), code entry, join by code
- [x] 2.5 Each colour once per game: the list marks games where my colour is taken, the host refuses a joiner in a worn colour, the lobby's shirt change greys worn colours
- [x] 2.3 Lobby: the code, Share (share sheet or copy), `?join=` links
- [x] 2.4 Messages: wrong code, full, too many tries, reconnecting, matches need internet

## 3. Tests

- [x] 3.1 Room unit tests over a fake relay (host takeover on gone, reconnect)
- [x] 3.2 e2e: three phones through a local server: open games list, wrong code, join by code and by link, a match, the host leaving
- [x] 3.3 The gameplay video script joins through the server

## 3b. Players leaving (owner's follow-up)

- [x] 3b.1 A match left with one connected player stops after 10 s (countdown, notice); three or more play on; unit tests and e2e (a late joiner from the list, 3 → 2 play on, 2 → 1 stops)

## 4. Hosting

- [x] 4.1 `deploy/`: Dockerfile, compose, Caddy site, install.sh, smoke test
- [x] 4.2 Workflows: `ci.yml` (tests, e2e, image build), `deploy.yml` on releases; the Pages workflow removed
- [ ] 4.3 One-time GitHub settings and the deploy key (owner), first release, GitHub Pages turned off

## 5. Docs

- [x] 5.1 Decisions D4 and D7 revised; architecture, gameplay, README, CLAUDE.md, `docs/hosting.md`
