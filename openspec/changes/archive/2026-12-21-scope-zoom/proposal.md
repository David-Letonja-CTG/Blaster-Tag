## Why

The owner wants to hit players who are far away, like a sniper. A shirt across a big room covers only a corner of the crosshair, so it never locks on: at least a fifth of the circle must be the shirt's colour.

## What Changes

- **A zoom button** (a scope reticle) on the match screen, above reload. Each tap steps the view 1× → 2× → 4× → 1×, and the button shows the step.
- **The camera picture is magnified** around the crosshair. The crosshair keeps its size on screen, so a far shirt fills more of it and can lock on and be hit.
- **Same rules:** a zoomed shot does the usual damage at the usual rate. The price is the narrow view: a zoomed player sees less of what comes from the sides. A dark scope edge shows while zoomed.
- **Target practice** gets the same button: the room and its drones are magnified the same way.
- **Code-drawn button icons:** the zoom and reload buttons get drawn neon icons, the same on every phone, instead of an emoji and a font glyph (the owner found them odd).
- The zoom goes back to 1× when a match or practice round ends.

Non-goals: optical zoom through the camera's own lenses (not available the same way on every phone), pinch to zoom, more damage or a slower fire rate for zoomed shots (the owner chose "only zoom").

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `aiming`: a zoom that magnifies the camera view; lock-on and hits read the magnified picture.
- `blaster`: the match screen shows the zoom button.

## Impact

- `public/js/app.js` (zoom state, the button, the practice view), `public/index.html`, `public/style.css`.
- No change to the match rules, the server or the messages.
- e2e: a camera that shows a small far-away shirt, which locks only when zoomed.
