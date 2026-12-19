# practice Specification

## Purpose
A round alone against drones, for when no one else is around: the same blaster and hit feedback as a match, with drones that hold their place in the room, fire back, and a score to beat.

## Requirements

### Requirement: Starting practice
The start screen SHALL offer Target practice. It SHALL start a round alone, with no shirt colour, no other phones and no internet. On iPhone it SHALL ask for motion access, as Host game and Join game do. During the round a quit button SHALL end it at once and return to the start screen.

#### Scenario: Practice alone
- **WHEN** a player with no shirt colour chosen taps Target practice
- **THEN** a 60-second round starts with the camera, the blaster and three drones

#### Scenario: Quit
- **WHEN** the player taps quit during the round
- **THEN** the round ends with no results and the start screen shows

### Requirement: Drones
Drones SHALL be drawn over the camera picture. With motion sensors, each drone SHALL keep its place around the player as the phone turns and tilts, the first one in front. Without sensors, the drones SHALL float in front of the player on the screen. Three drones SHALL be up at once, and a destroyed drone SHALL be replaced after 0.6 s. When no drone is on screen, an arrow at the edge SHALL point toward the nearest one.

#### Scenario: Turning to find one
- **WHEN** a drone is behind the player
- **THEN** the edge arrow points toward it, and turning the phone brings it into view

#### Scenario: No sensors
- **WHEN** the phone gives no motion readings
- **THEN** the drones float on the screen in front of the player

### Requirement: Shooting drones
Firing SHALL use the match's blaster, charges, reload and feedback. A shot SHALL hit a drone whose centre is inside the crosshair circle, and SHALL take the same damage as a hit on a player. A drone SHALL have a player's health, so the same number of hits destroys it. While a drone is in the circle, the crosshair SHALL lock on and show "DRONE" with its health.

#### Scenario: Four hits
- **WHEN** a player lands four shots on one drone
- **THEN** each shows a hit marker and "−25", the fourth destroys the drone, and the score goes up by one

#### Scenario: A miss
- **WHEN** a player fires with no drone in the crosshair
- **THEN** a charge is used and nothing is hit

### Requirement: Drones fire back
The player SHALL have a player's health during practice. From 3 s into the round, one drone at a time SHALL charge up for 1.2 s, visibly and with a warning sound, and then fire.
- **A shot that lands:** the player SHALL lose the same health as from a player's hit, with the same red flash and vibration. An arc at the screen's edge SHALL point toward that drone.
- **Destroying the drone while it charges** SHALL cancel its shot.
- **At 0 health,** the player SHALL be down for 3 s, unable to fire, with a countdown. They SHALL then come back at full health while the round's clock keeps running.
- **Attacks** SHALL come 3.5–6 s apart, and none SHALL start while the player is down.

#### Scenario: A drone fires
- **WHEN** a drone finishes charging
- **THEN** the player's health drops by 25, the screen flashes red, and the arc points toward that drone

#### Scenario: Stopped in time
- **WHEN** the player destroys a drone while it charges
- **THEN** its shot never comes

#### Scenario: Downed
- **WHEN** a drone's shot takes the player's last 25 health
- **THEN** the player is down for 3 s, cannot fire, and then comes back at 100

### Requirement: Results
When the 60 seconds are up, the round SHALL end, and later shots SHALL count for nothing. The results SHALL show the drones destroyed, the accuracy (hits out of shots), the times downed and the phone's best score, marking a new best. They SHALL offer Again (a new round) and Back (the start screen). The best score SHALL be kept on the phone.

#### Scenario: Time up
- **WHEN** a round ends with 7 drones destroyed and 28 hits from 35 shots
- **THEN** the results show 7 drones and 80% accuracy

#### Scenario: New best
- **WHEN** a round's score beats the phone's best
- **THEN** the results mark it as a new best, and the next round's results show it as the best
