# blaster Specification

## Purpose
Firing, ammunition and the feedback a player gets for shooting and being shot (D5: a sci-fi blaster, never a realistic gun).

## Requirements

### Requirement: Firing
During a match, a toy sci-fi blaster SHALL be shown at the lower right of the screen, pointing toward the crosshair (D5). Tapping anywhere on the screen except the reload button SHALL fire it. Shots SHALL be at least 0.22 s apart. An eliminated player SHALL NOT fire, and their blaster SHALL be hidden. Each shot SHALL show the blaster kicking back with a flash at its muzzle, and a beam from the muzzle to the crosshair, and SHALL play a synthesized blaster sound. Other phones SHALL hear a quieter shot sound.

#### Scenario: A tap
- **WHEN** a living player taps the screen
- **THEN** the blaster kicks back, a beam runs from its muzzle to the crosshair with a blaster sound, and one charge is used

#### Scenario: Tapping fast
- **WHEN** a player taps twice within 0.1 s
- **THEN** only one shot is fired

#### Scenario: Eliminated
- **WHEN** a player is eliminated
- **THEN** their blaster is hidden until they respawn

### Requirement: Charges and reload
The blaster SHALL hold 10 charges, shown as pips. When it is empty, it SHALL reload by itself. The reload button SHALL reload at any time unless the blaster is already full. A reload SHALL take 1.8 s, and the blaster SHALL NOT fire during it. Tapping with no charges SHALL click and start a reload. A player who respawns or starts a match SHALL have a full blaster.

#### Scenario: Empty blaster
- **WHEN** the tenth charge is fired
- **THEN** the blaster reloads and is full again 1.8 s later

#### Scenario: Reload when full
- **WHEN** the player taps reload with 10 charges
- **THEN** nothing happens

### Requirement: Feedback
- **Firing on a lock:** when a player fires while locked on an opponent, a faint hit marker SHALL show at once.
- **A hit the host accepts:**
  - The shooter SHALL see a full hit marker and the damage as a number that floats up from the crosshair ("−25"), and hear a confirmation sound.
  - A hit the host refuses SHALL show nothing more.
- **An elimination:**
  - The shooter SHALL see a red marker, hear a fanfare and be told whom they eliminated.
  - An elimination within 8 s of the shooter's previous one SHALL be called out: Double for the second in a row, Triple for the third, and Rampage for any after that.
- **Being hit:** the phone SHALL vibrate where it can, flash red at the edges, and say who hit them.
- **Being eliminated:** the screen SHALL turn dark red and show who eliminated them and a countdown to respawn.
- **Other eliminations:** everyone else SHALL see who eliminated whom.

#### Scenario: Hit
- **WHEN** Ana hits Bor without eliminating him
- **THEN** Ana sees a hit marker and "−25", and Bor's phone vibrates, flashes red and says "Hit by Ana"

#### Scenario: Elimination
- **WHEN** Ana's fourth hit eliminates Bor
- **THEN** Bor's screen shows "ELIMINATED by Ana" with a countdown, and Ana is told she eliminated Bor

#### Scenario: A refused hit
- **WHEN** Ana fires locked on Bor while Bor is in spawn protection
- **THEN** Ana sees only the faint marker, and no damage number

#### Scenario: Double
- **WHEN** Ana eliminates Bor and then Cid 5 s later
- **THEN** Ana's screen calls out "Double"

### Requirement: The match screen
The match screen SHALL show:
- every player's name, colour and eliminations;
- the player's own health bar, which turns red at a quarter or less;
- the charges;
- the blaster;
- a reload button at the left, above the health bar;
- a zoom button above the reload button, showing the zoom step (spec: aiming).

While reloading, the blaster SHALL dip down. At a quarter of health or less, the edges of the player's own screen SHALL pulse red until they are healed or eliminated. The screen SHALL stay awake during play where the phone allows it.

#### Scenario: Low health
- **WHEN** a player is down to 25 health
- **THEN** their health bar is red and the edges of their screen pulse red

#### Scenario: Reloading
- **WHEN** a player taps reload
- **THEN** the blaster dips down until the reload is done

### Requirement: Where a hit came from
Each shot SHALL carry the shooter phone's compass direction (the way its camera faces), where the phone has a compass and the player allowed it. The host SHALL pass that direction on with the hit, without changing the hit's rules. When a hit player's phone knows its own compass direction, it SHALL show a red arc at the edge of the screen, toward the shooter, for about 1.5 s. The arc is 0° at the top when the shooter is in front, on the right or left when the shooter is to that side, and at the bottom when the shooter is behind. If either phone has no compass direction, no arc SHALL be shown. iPhone SHALL ask for motion access once, when the player taps Host game or Join game; refusing it only turns the arc off.

#### Scenario: Shot from the left
- **WHEN** Bor faces north and Ana, facing east, hits him
- **THEN** Bor's arc shows on the left

#### Scenario: Shot from behind
- **WHEN** Bor faces north and Ana, facing north, hits him
- **THEN** Bor's arc shows at the bottom

#### Scenario: No compass
- **WHEN** Ana's phone has no compass and she hits Bor
- **THEN** Bor's phone flashes red as before, with no arc
