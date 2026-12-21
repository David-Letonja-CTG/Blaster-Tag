## Context

The phone decides a hit by reading the camera picture under the crosshair (D2): `readBox` maps the crosshair's box on screen to the matching square of the video, and `aimAt` needs a fifth of the circle in one opponent's colour. A shirt far away is a few video pixels, under that fifth.

## Goals / Non-Goals

**Goals:** hit a far shirt by zooming; the same on Android and iPhone; nothing changes for the host or the rules (D3).

**Non-Goals:** optical zoom, pinch, sniper damage.

## Decisions

### Digital zoom by scaling the video

The match video is scaled with a CSS transform around the screen's centre (`scale(2)`, `scale(4)`), and its box on screen grows with it. `readBox` already works from the video's box on screen, so the crosshair's square maps to a smaller part of the video with no other change: the shirt fills more of the circle.

- *Alternative:* the camera's own `zoom` constraint. Android Chrome supports it on many phones, iPhone Safari does not, and each phone has its own range and steps. Rejected for now: one behaviour everywhere matters more than sharpness.
- *Sharpness:* the video is asked for at 1280×720, so 4× is about 320 lines across the screen's height: soft, but colour detection works on blurred colour.

### One button, three steps

A round button above reload, drawn as a scope reticle with the step inside it: 1× → 2× → 4× → 1×, showing the current step. It works with the left thumb while the right taps to fire. A dark edge (a CSS vignette, no blur) marks the zoomed view; the crosshair and the blaster stay as they are.

### Practice

The practice view places drones at `angle / degPerPx` from the crosshair. Zoom divides `degPerPx` by the step, and the drones are drawn bigger by the same factor, so the room and its drones look magnified as in a match. The aim test stays "the drone's centre inside the crosshair on screen", so its radius in degrees shrinks by the same factor.

### When it resets

The zoom goes back to 1× when the match screen is left (results, lobby) and when a practice round starts or ends. Being eliminated keeps it, so a player can respawn already zoomed.

## Risks / Trade-offs

- **Shake:** 4× magnifies hand shake four times. Accepted: the step is the player's choice.
- **Background:** a zoomed wall the same colour as a shirt fills the circle as easily as a shirt. The same risk as standing close to it, noted in the playtest list.
