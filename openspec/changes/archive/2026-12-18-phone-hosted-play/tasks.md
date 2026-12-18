## 1. Match rules in the browser

- [x] 1.1 Move `src/game.js` to `public/js/game.js`; add seats, the 8-player cap and restore-from-state (timers as time remaining)
- [x] 1.2 Tests: seats, cap, restore keeps phase, health, scores and countdowns

## 2. Signal codes and QR

- [x] 2.1 `public/js/net/signal.js`: SDP → short code and code → SDP (template), with code validation
- [x] 2.2 Copy `jsqr` and `qrcode-generator` into `public/vendor/` on install; QR show and camera scan helpers
- [x] 2.3 Tests: code round trip from Chrome-like and Safari-like SDPs, rejection of foreign codes, a code survives QR encode → decode

## 3. The mesh and host takeover

- [x] 3.1 `public/js/net/room.js` (+ `link.js`): links, host relay of `sig`, higher seat offers, heartbeats, host loss, election, claims and stepping down
- [x] 3.2 The host runs the match through the same handler as the remote messages
- [x] 3.3 Tests: the election rule (pure) for loss, unreachable or departed players, and a phone left alone (a returning old host is covered by the room's claim rules, not yet by a test)

## 4. Screens

- [x] 4.1 Join screen: Host game / Join game; scanner and reply screens; connection failure message
- [x] 4.2 Lobby: host mark, Add player (QR + Scan reply) for the host, "hosted by" for others, the host hint; Add player on the results screen
- [x] 4.3 "X is hosting now" notice on takeover

## 5. Installable and published

- [x] 5.1 Manifest, icons, service worker with a versioned cache
- [x] 5.2 `npm run build` → `dist/`; `npm run dev` https file server only (no match, no WebSocket); drop `ws` and `qrcode-terminal`
- [x] 5.3 `.github/workflows/pages.yml`: test, build, deploy to Pages; enable Pages

## 6. Validation

- [x] 6.1 `npm run e2e`: three browsers with fake cameras host and join (debug codes), play, the host leaves mid-match, the match goes on under the new host
- [x] 6.2 `npm test` and `npm run e2e` pass; `openspec validate phone-hosted-play --strict`
- [x] 6.3 Docs: README, architecture, gameplay, decisions (D4), CLAUDE.md
- [x] 6.4 Try on real phones (owner): an Android and an iPhone, host and join both ways, the host leaving (moved to docs/playtest.md, a standing checklist)
