# Design

## Style

- **Colours:** the existing neon palette is kept: cyan `#35f0ff`, hot pink `#ff3b6b` and green
  `#5dff9a` on near-black.
- **Shapes:**
  - Cut corners (`clip-path` polygons) mark panels and buttons as "tech".
  - Thin cyan corner brackets mark focus and lock-on.
- **Type:** system fonts, uppercase and spaced for headings and labels, italic and heavy for the
  logo. Numbers use tabular figures.

## Menus

- **Background:** one fixed layer behind every menu.
  - A perspective grid floor scrolls toward the player.
  - A glowing horizon band sits above it.
  - Faint scanlines run over all of it.
  - It is drawn with CSS gradients, and only its `transform` animates.
- **Logo:** cyan and pink, with an offset "chromatic" shadow and a short glitch flicker every few
  seconds.
- **Section headings:** carry a thin rule that fades out to the right.
- **Buttons:**
  - Primary buttons have cut corners and a light sweep every few seconds.
  - Ghost buttons have a cut-corner outline.
  - Pressing a button shrinks it slightly.
- **Player rows:** cut-corner glass panels with a stripe in the player's shirt colour on the left,
  a seat number, and a slide-in when they appear.
- **Kill choices:** a segmented control.
- **Results:** rank numbers, and a crown and glow on the winner.

## Match screen (over live camera)

Only transforms and opacity animate, with no `backdrop-filter` over the video.

| Element | Look |
|---|---|
| Visor | Four L-shaped corner brackets and a faint vignette |
| Reticle | A ring split in four arcs, with tick marks. On lock it tightens, takes the target's colour, and four brackets snap in. |
| Top bar | The players' chips, with the leader marked, and "First to N" |
| Health | A slanted bar cut into one segment per hit (max health ÷ damage), with the number beside it |
| Charges | The cells and a count (8/10) |
| Reload button | A ring that fills over the reload time (CSS animation with the duration set from the code) |
| Toast and streak | Slanted banners |
| Eliminated | A glitching title, and a ring that empties as the respawn counts down (`--p` set each frame) |

## Reduced motion

`prefers-reduced-motion: reduce` turns off the decorative animations: the grid scroll, the logo
glitch, the button sweep and the reticle spin. Feedback that carries meaning stays, such as hit
markers and the damage arc.

## Tests

The e2e already walks every screen. It gains checks that:
- the health number shows 50 after two hits;
- the goal shows "First to 5".

Screenshots of each screen are reviewed by eye.
