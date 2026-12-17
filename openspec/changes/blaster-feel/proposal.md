# Proposal

## Why

On 2026-12-17 the owner asked for the match to feel more like a shooter. They want:
- a blaster on screen;
- a mark on the player being aimed at;
- better hit markers;
- an indicator of where damage comes from.

The owner chose **one blaster, for looks only**: no weapon choice and no change to the rules. They
agreed to use Kenney's free *Blaster Kit* (CC0) for the blaster's look.

**Playable outcome:** in a match, your toy blaster sits in the lower right and kicks back with a
flash when you fire, and its beam starts from its muzzle. The player under your crosshair is tagged
with their name and remaining health. Hits answer with a marker and a "−25", and eliminations in
quick succession are called out. When you're hit, a red arc at the edge of the screen shows roughly
which way the shot came from, using the phones' compasses.

## What Changes

- **The blaster on screen.**
  - A picture rendered in Blender from Kenney's `blaster-a` model, held at the lower right.
  - It recoils with a muzzle flash on every shot, the beam runs from its muzzle to the crosshair,
    and it dips down while reloading.
  - The reload button moves to the left, above the health bar.
- **Target tag.** When the crosshair locks on, the tag below it shows the player's name and a
  health bar.
- **Hit feedback.**
  - A faint marker as soon as a shot leaves locked on someone.
  - A full marker and a floating damage number when the host confirms the hit.
  - Eliminations within 8 s of each other are called out: Double, Triple, Rampage.
  - Your own screen pulses red at the edges at 25 health or less.
- **Damage direction.**
  - Each shot carries the shooter's compass heading, and the host passes it on with the hit.
  - The hit player's phone compares it with its own heading and shows a red arc toward the shooter.
  - iPhone asks once for motion access, when the player taps Host game or Join game.
  - With no compass on either phone, there is no arc; the existing red flash remains.
- **D6 revised:** art may also be free-licence files (CC0 and similar), with the source and
  licence kept in `art/source/` and listed in the docs.

## Capabilities

### Modified Capabilities

- `blaster`: firing (the blaster and its muzzle), feedback (markers, damage numbers, multi-kills,
  low health, damage direction), the match screen (blaster, reload button).
- `aiming`: lock-on shows a target tag with health.

## Non-goals

- More than one blaster, or blasters with different stats.
- Any change to health, damage, fire rate or the host's checks.
- Pinpointing where a shooter is: the compass gives a rough direction, not a position.

## Impact

- **Code:**
  - `public/js/app.js` and `style.css`: the screen.
  - A new `public/js/compass.js`: pure heading maths, and reading the phone's sensors.
  - `public/js/net/room.js`: the host passes `dir` on with the hit event.
- **Art:**
  - `art/render_blaster.py` and `art/source/` (the model, its texture and the Kenney licence).
  - `public/img/blaster.png` and `blaster.json` (where the muzzle is).
- **Offline:** the new files are added to the service worker's list.
- **Docs:** decisions (D6), architecture (third-party art), gameplay.
