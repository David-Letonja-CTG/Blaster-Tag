## 1. The blaster

- [x] 1.1 `art/render_blaster.py` renders Kenney's blaster-a (source + licence in `art/source/`) to `public/img/blaster.png` + `blaster.json`
- [x] 1.2 The blaster at the lower right; recoil, muzzle flash and the beam from the muzzle; reload dip; hidden while eliminated; reload button moved left
- [x] 1.3 The service worker lists the new files

## 2. Target tag and hit feedback

- [x] 2.1 Lock-on tag with name and health bar
- [x] 2.2 Faint marker on a locked shot, full marker and damage number on the host's hit; multi-kill callouts; low-health pulse

## 3. Damage direction

- [x] 3.1 `public/js/compass.js`: camera heading from orientation (pure), relative direction (pure), sensor reading with smoothing, iPhone permission on Host/Join
- [x] 3.2 Shots carry `dir`; the host passes it on with the hit event; the hit phone shows the arc
- [x] 3.3 Tests: heading and relative direction maths; the host passes `dir` on (fake link)

## 4. Validation

- [x] 4.1 `npm run e2e` checks the blaster, the target tag's health and the arc's direction (headings set through the debug hook)
- [x] 4.2 `npm test`, `npm run e2e`, `openspec validate blaster-feel --strict`
- [x] 4.3 Docs: decisions (D6), architecture (art), gameplay; README credit to Kenney
- [x] 4.4 Try on real phones (owner): the compass arc indoors and outdoors, the blaster's look over a real camera (moved to docs/playtest.md, a standing checklist)
