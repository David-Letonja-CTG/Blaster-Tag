## 1. Match rules in the browser

- [ ] 1.1 Move `src/game.js` to `public/js/game.js`; add seats, the 8-player cap and restore-from-state (timers as time remaining)
- [ ] 1.2 Tests: seats, cap, restore keeps phase, health, scores and countdowns

## 2. Signal codes and QR

- [ ] 2.1 `public/js/net/signal.js`: SDP → short code and code → SDP (template), with code validation
- [ ] 2.2 Copy `jsqr` and `qrcode-generator` into `public/vendor/` on install; QR show and camera scan helpers
- [ ] 2.3 Tests: code round trip from Chrome-like and Safari-like SDPs, rejection of foreign codes, a code survives QR encode → decode

## 3. The mesh and host takeover

- [ ] 3.1 `public/js/net/mesh.js`: links, host relay of `sig`, higher seat offers, heartbeats, host loss, election, claims and stepping down
- [ ] 3.2 The host runs the match through the same handler as the remote messages
- [ ] 3.3 Tests: the election rule (pure) for loss, ties and a returning old host

## 4. Screens

- [ ] 4.1 Join screen: Host game / Join game; scanner and reply screens; connection failure message
- [ ] 4.2 Lobby: host mark, Add player (QR + Scan reply) for the host, "hosted by" for others, the host hint; Add player on the results screen
- [ ] 4.3 "X is hosting now" notice on takeover

## 5. Installable and published

- [ ] 5.1 Manifest, icons, service worker with a versioned cache
- [ ] 5.2 `npm run build` → `dist/`; `npm run dev` https file server only (no match, no WebSocket); drop `ws` and `qrcode-terminal`
- [ ] 5.3 `.github/workflows/pages.yml`: test, build, deploy to Pages; enable Pages

## 6. Validation

- [ ] 6.1 `npm run e2e`: three browsers with fake cameras host and join (debug codes), play, the host leaves mid-match, the match goes on under the new host
- [ ] 6.2 `npm test` and `npm run e2e` pass; `openspec validate phone-hosted-play --strict`
- [ ] 6.3 Docs: README, architecture, gameplay, decisions (D4), CLAUDE.md
- [ ] 6.4 Try on real phones (owner): an Android and an iPhone, host and join both ways, the host leaving
