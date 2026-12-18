# Proposal

## Why

On 2026-12-17 the owner asked for the menus and the match screen to look "a bit fancier, more
advanced": still simple, but less plain. The game should feel like a sci-fi toy, not a form.

**Playable outcome:**
- **The menus** sit on a moving neon grid. Panels and buttons have cut corners, and the main
  buttons have a light sweep. The player list shows each player's colour as a glowing stripe.
- **The match screen** looks like a visor:
  - corner brackets frame the view;
  - the crosshair is a segmented reticle whose brackets snap onto a locked player;
  - health shows in segments with a number;
  - the charges show a count, and the reload button fills as the reload runs;
  - the goal ("First to 5") is at the top.
- **The eliminated screen** counts down on a ring.
- **The results** rank the players, and the winner is crowned.

## What Changes

- A new `look` capability:
  - the menus' style;
  - the match screen's visor, reticle, health segments, charge count, reload progress and goal;
  - the eliminated countdown ring;
  - ranked results.
- Decorative motion stops when the phone asks for reduced motion.
- Everything is CSS and code, with no new art files or fonts (D6).
- No rule changes.

## Capabilities

### New Capabilities

- `look`: how the menus and the match screen are styled.

## Non-goals

- New screens, or new settings.
- A custom font. That would need a licensed font file; system fonts are kept.

## Impact

- `public/style.css`, `public/index.html`, and small additions to `public/js/app.js` (the HUD
  numbers, the reload and countdown progress, the ranks).
- **Performance:** the match screen draws over live camera video. Its effects are transforms and
  opacity only, with no blur over the video, so older phones keep a smooth frame rate.
