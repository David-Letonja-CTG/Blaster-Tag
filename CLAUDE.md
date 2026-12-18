# BLASTER TAG — Agent Guide

Camera laser tag for phones. Players wear single-colour T-shirts and walk around for real. They
shoot each other with sci-fi blasters by pointing the phone camera at another player's shirt. One
phone hosts the match, and the others join by QR codes over the same Wi-Fi, with no server.

- Vision and roadmap: `docs/product-vision.md`
- Binding decisions (D1–D7): `docs/decisions.md`. If a task conflicts with one, raise it; don't
  silently override it.
- How it is built: `docs/architecture.md`. How it plays and where the numbers are:
  `docs/gameplay.md`.
- Specs and changes: `openspec/`

## Hard rules

1. **No server during play.** The game is static files on GitHub Pages and works offline. Phones
   link directly (WebRTC, no ICE servers), and the host's phone runs the match. Nothing may need
   the internet once the app is loaded.
2. **The host is the authority** (D3). The shooter's phone claims hits, and the host's `Game`
   confirms them. Rules live in `public/js/game.js`, which is pure (no DOM, no network, no timers)
   and tested in Node.
3. **Hits come from shirt colour** (D2), in `public/js/color.js`, which is pure and tested.
4. **Blasters, never realistic guns** (D5). Art is code-drawn or freely licensed (CC0 and similar),
   with its source and licence in `art/source/`; all sound is synthesized (D6). New third-party
   code or art needs a permissive licence and an entry in `docs/architecture.md`.
5. **Plain JavaScript modules, no bundler** (D1). Paths stay relative, because Pages serves the
   game under `/Blaster-Tag/`. Every new file the app needs goes into `FILES` in `public/sw.js`.
6. **No placeholders that pretend to work.** Every visible button does something.

## Commands

```bash
npm install          # also copies the QR libraries into public/vendor
npm test             # unit tests (node --test)
npm run e2e          # three headless phones: host, join by codes, play, host leaves (Playwright)
npm run dev          # https on the Wi-Fi to try changes on phones (accept the certificate once)
npm run build        # dist/ for Pages (CI does this and publishes main)
npm run icons        # re-render the PNG icons from public/icons/icon.svg
blender -b -P art/render_blaster.py   # re-render the on-screen blaster (Blender 4.5)
BLENDER=… node scripts/media/make.mjs  # gameplay videos: rendered room as the camera, recorded play
npx playwright install chromium   # once per machine, for e2e and icons
```

`?debug` in the URL turns off the service worker and exposes `window.__bt`, which the e2e uses to
pass codes as text and set compass headings.

## Workflow: SPEC → PLAN → IMPLEMENT → VALIDATE → PLAYTEST

This uses the OpenSpec CLI (`spec-driven` schema). Capability specs live in `openspec/specs/`, and
changes in `openspec/changes/<id>/` (proposal, delta specs, design, tasks).
- Commands: `/opsx:propose`, `/opsx:apply`, `/opsx:archive`.
- Validate with `openspec validate <change> --strict`.

A change is required for anything that alters player-visible behaviour, rules or architecture.
Typos, refactors and tuning numbers don't need one.

- **Validate:** `npm test` and `npm run e2e`, then review the changed files against the spec
  scenarios and the hard rules, and keep the docs current.
- **Playtest:** real phones are the only full test of the camera, QR and Wi-Fi. Say plainly what
  was only tested headless.

## Conventions

- Prettier style: 100 columns, single quotes.
- Comments explain *why* and point at the spec or decision (`spec: phone-hosting`, `D3`).
- Diagrams in docs are Mermaid (` ```mermaid `), never ASCII art; GitHub draws them.
- Report honestly what is implemented, tested, and still missing.
