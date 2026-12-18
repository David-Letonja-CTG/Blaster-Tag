# Design

## Who owns what

| State | Owner |
|---|---|
| The round: drones, hits, timer, score | `Drill` in `practice.js` (pure, given the time and a random source) |
| The camera's view direction | `compass.js`, from `deviceorientation` |
| Drawing drones, the edge arrow, the HUD | `app.js` and `style.css` |
| Best score | `localStorage` (`bt.practiceBest`) |

There is no room and no host. The match code isn't involved, except the shared blaster
feedback: shot effects, markers, damage numbers and streaks.

## The view direction

The camera looks along the device's −Z axis. With the W3C rotation
(`R = Rz(alpha)·Rx(beta)·Ry(gamma)`) the camera's direction is:
- `x = −cos α sin γ − sin α sin β cos γ`
- `y = −sin α sin γ + cos α sin β cos γ`
- `z = −cos β cos γ`

From that, `yaw = atan2(x, y)` (the heading formula already used for the damage arc) and
`pitch = asin(z)`. An upright phone has pitch 0, and tilting the top back looks up.

**Which event:** practice uses the plain `deviceorientation` event. Its `alpha` comes from the
gyroscope, relative to where the phone started, so it is smooth and needs no north. Yaw and
pitch are smoothed lightly.

**Roll** (turning the phone sideways) is ignored, because the game is held upright.

## Placing drones on the screen

`degPerPx = 60° / screen height`. This is about the vertical view of a phone's rear camera in
portrait, with the picture covering the screen. A drone at `(yaw, pitch)` is drawn at:
- `x = centre + wrap180(yaw − viewYaw) / degPerPx`
- `y = centre − (pitch − viewPitch) / degPerPx`

The scale is approximate. Drones may slide a little against the room as the phone turns, which
is fine for practice.

## The round

| | |
|---|---|
| Length | 60 s |
| Drones at once | 3. A new one appears 0.6 s after one is destroyed. |
| Drone health | the player's (100), and each hit takes the player's damage (25) |
| Placement, with sensors | the first drone within ±15° of where the phone faced at the start; later ones anywhere around, pitch −8°…22°, at least 25° apart |
| Placement, without sensors | within ±14° across and ±20° up and down of the screen centre, at least 10° apart |
| Motion | a slow sway: ±6° across, ±3° up and down, each drone at its own phase |
| Hit | the drone's centre is inside the crosshair circle at the moment of firing (measured as an angle, so wrap-around at 0°/360° works) |
| Lock-on | the same test, every frame, shown as the crosshair lock and the tag "DRONE" with its health |
| Score | drones destroyed. Accuracy = hits ÷ shots. |

When time is up, the results screen shows the score, the accuracy and the best score, a
**new best** mark when the best was beaten, and the **Again** and **Back** buttons. **Quit** (✕)
ends the round at any time without results.

## Off-screen drones

When no drone is on screen, an arrow at the edge of the screen points toward the nearest one,
by the angle on the screen from the centre to it.

## Testing

- **Unit (`Drill`):**
  - three drones at the start, and the first one in front;
  - spacing between drones;
  - hit inside the circle, miss outside;
  - hits across the 0°/360° wrap;
  - four hits destroy a drone, which counts and is replaced after the gap;
  - no shots count after time is up;
  - accuracy.
- **Unit (view):** yaw and pitch for an upright phone, tilted up and tilted down.
- **E2E (one phone, no sensors):**
  - start practice; drones show;
  - point the view at a drone through the debug hook, and four shots destroy it;
  - finish the round through the hook; the results show 1 drone and 100% accuracy.
