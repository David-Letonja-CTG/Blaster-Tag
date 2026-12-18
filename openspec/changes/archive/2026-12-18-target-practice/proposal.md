# Proposal

## Why

On 2026-12-18 the owner asked for target practice, "so I could actually play without anyone".
Until now, every round needs at least two phones.

**Playable outcome:** on the start screen, **Target practice** starts a 60-second round alone.
- Glowing drones hover around you, drawn over the camera picture.
- The phone's motion sensors hold each drone in its spot in the room, so you turn and tilt the
  phone to find them. An arrow at the edge of the screen points to the nearest one.
- A drone takes as many hits as a player. You use the same blaster, charges and reload as in a
  match, and you get the same hit markers and multi-kill callouts.
- At the end you see how many drones you destroyed, your accuracy, and your best score.
- *Added 2026-12-18, at the owner's request ("maybe drones could hit me also?"):* the drones
  fire back.
  - Every few seconds one drone charges up for 1.2 s, with a glowing eye and a warning tone.
    Destroy it in time and its shot never comes.
  - Otherwise you take a player's damage, with the red flash, the vibration, and the damage arc
    pointing at the drone.
  - At 0 health you are down for 3 s, then back at full health.

## What Changes

- A new `practice` capability: the round, the drones, aiming at them, the drones firing back,
  the results, and the best score.
- **Without motion sensors** (a laptop, or a refused iPhone permission), the drones float in front
  of you on the screen instead.
- The start screen gets a Target practice button. It needs no shirt colour and no Wi-Fi.
- No change to matches.

## Capabilities

### New Capabilities

- `practice`: target practice alone against virtual drones.

## Non-goals

- Difficulty levels, dodging shots, or online scores.
- Practising against real shirts. This round is about aiming, firing rhythm and reloading.

## Impact

- **New code:**
  - `public/js/practice.js`: pure rules for the round (drones, hits, timer, score), with unit
    tests.
  - `compass.js`: the camera's view direction (turn and tilt) from the phone's motion sensors.
- **`app.js`, `index.html`, `style.css`:**
  - the button;
  - the round on the match screen (drones, edge arrow, timer, quit);
  - the results screen.
- **Saved on the phone:** the best score, in `localStorage`, with no other saved data.
- The service worker lists the new file.
