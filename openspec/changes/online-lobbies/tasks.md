## 1. The server

- [x] 1.1 `server/rooms.js`: the pure room registry (codes, members, relay targets, status, limits, 60 s empty grace), with unit tests
- [x] 1.2 `server/index.mjs`: static files, `/api/lobbies`, `/health`, the `/rooms` WebSocket (origins, message size and rate limits); `--dev` for https on the Wi-Fi
- [x] 1.3 npm scripts: `dev`, `start`; `ws` dependency; the old dev server removed

## 2. The phones

- [x] 2.1 `net/relay.js`: one WebSocket with reconnect; `net/room.js` over it (host takeover on `gone`, reconnect re-enter); link, signal, QR code and libraries removed
- [x] 2.2 Start screen: open games list (refresh, empty and offline states), code entry, join by code
- [x] 2.3 Lobby: the code, Share (share sheet or copy), `?join=` links
- [x] 2.4 Messages: wrong code, full, too many tries, reconnecting, matches need internet

## 3. Tests

- [x] 3.1 Room unit tests over a fake relay (host takeover on gone, reconnect)
- [x] 3.2 e2e: three phones through a local server: open games list, wrong code, join by code and by link, a match, the host leaving
- [x] 3.3 The gameplay video script joins through the server

## 4. Hosting

- [x] 4.1 `deploy/`: Dockerfile, compose, Caddy site, install.sh, smoke test
- [x] 4.2 Workflows: `ci.yml` (tests, e2e, image build), `deploy.yml` on releases; Pages publishes the forwarder
- [ ] 4.3 One-time GitHub settings and the deploy key (owner), first release, the forwarder checked

## 5. Docs

- [x] 5.1 Decisions D4 and D7 revised; architecture, gameplay, README, CLAUDE.md, `docs/hosting.md`
