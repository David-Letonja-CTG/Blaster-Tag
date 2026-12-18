# Design

## Decisions relied on

- **D5:** a toy sci-fi blaster, not a realistic gun. Kenney's `blaster-a` is a chunky purple toy.
- **D3:** the host stays the authority. Health and damage are unchanged. The host only passes the
  shooter's heading on with the hit.
- **D6:** revised here to allow free-licence art files, kept with their source and licence.

## Who owns what

| State | Owner |
|---|---|
| The blaster picture, recoil, flash, beam | each phone (view only) |
| The phone's compass heading | each phone. It is sent with each shot, and nowhere else. |
| Pending hit markers, multi-kill timing, low-health pulse | each phone |
| Hits, damage, eliminations | the host (unchanged) |

## The blaster picture

`art/render_blaster.py` runs Blender headless:
- **Input:** Kenney's `blaster-a.glb`.
- **Camera:** a first-person eye behind, left of and above the blaster. The camera frame is
  panned so the grip runs off the bottom edge, as if the blaster is held.
- **Lights:** a key light, a cyan rim (the game's colour) and a soft fill.
- **Output:** a transparent 900×900 PNG, and a JSON file with the muzzle's position in the
  picture.

The page places the picture at the lower right and uses the muzzle position to start the beam and
the flash. Recoil and the reload dip are CSS transforms on the picture, so there is one picture
and no animation frames.

## Compass heading

What we need is the direction the **rear camera** faces, measured clockwise from north.
- **iPhone:** `deviceorientation` gives `webkitCompassHeading` once motion access is allowed.
  iPhone has to ask for it, so that happens on the Host game and Join game taps, which count as
  user gestures.
- **Android:** `deviceorientationabsolute` gives `alpha`, `beta` and `gamma` relative to the
  earth. The rear camera looks along the device's −Z axis. Its compass direction comes from the
  rotation matrix (the W3C Device Orientation spec's worked example), and it holds for a phone held
  upright.
- **Smoothing:** readings are smoothed on the circle (unit vectors averaged with a low-pass), so
  the jump between 359° and 1° doesn't swing it.

**When a shot hits:**
- The shooter's phone sends `dir`: its heading, or nothing.
- The host's hit event carries `dir` on to everyone.
- The hit player's phone works out the direction of the shooter:
  `bearing = dir + 180`, because the shooter faced the target, so the target is looking back along
  that line.
- It then takes `relative = bearing − own heading`, in −180…180, and shows an arc there:
  0° at the top (in front), 90° on the right, and ±180° at the bottom (behind).

**Accuracy:** compasses are off by 15–30° near steel and electronics. That's why it's an arc 90°
wide, not an arrow.

## Hit feedback timing

- **On firing with a lock:** a small faint marker shows straight away.
- **When the host's hit event arrives** (about 20–100 ms on Wi-Fi): the full marker shows, with a
  "−25" that floats up from the crosshair.
- **A refused hit** (for example, the target was in protection): only the faint marker was shown.
- **Multi-kills:** each of your eliminations within 8 s of the previous one counts up, and the
  callout shows Double at 2, Triple at 3, and Rampage at 4 or more.

## Tests

- **Unit:**
  - The camera heading for a phone held upright facing north, east and west, and tilted.
  - The relative direction, including wrap-around at 0°/360°.
  - The host passing `dir` on, by driving a room with a fake link.
- **E2E:**
  - The blaster shows, and the beam starts at its muzzle.
  - The target tag shows the target's health.
  - With headings set through the debug hook, the hit player's arc points the right way.
