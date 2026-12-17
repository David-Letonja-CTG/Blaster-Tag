# blaster Specification

## Purpose
Firing, ammunition and the feedback a player gets for shooting and being shot (D5: a sci-fi blaster, never a realistic gun).

## Requirements

### Requirement: Firing
During a match, tapping anywhere on the screen except the reload button SHALL fire the blaster. Shots SHALL be at least 0.22 s apart. An eliminated player SHALL NOT fire. Each shot SHALL show a beam from the lower right toward the crosshair and play a synthesized blaster sound. Other phones SHALL hear a quieter shot sound.

#### Scenario: A tap
- **WHEN** a living player taps the screen
- **THEN** a beam and a blaster sound go off and one charge is used

#### Scenario: Tapping fast
- **WHEN** a player taps twice within 0.1 s
- **THEN** only one shot is fired

### Requirement: Charges and reload
The blaster SHALL hold 10 charges, shown as pips. When it is empty, it SHALL reload by itself. The reload button SHALL reload at any time unless the blaster is already full. A reload SHALL take 1.8 s, and the blaster SHALL NOT fire during it. Tapping with no charges SHALL click and start a reload. A player who respawns or starts a match SHALL have a full blaster.

#### Scenario: Empty blaster
- **WHEN** the tenth charge is fired
- **THEN** the blaster reloads and is full again 1.8 s later

#### Scenario: Reload when full
- **WHEN** the player taps reload with 10 charges
- **THEN** nothing happens

### Requirement: Feedback
- **Landing a hit:** the shooter SHALL see a hit marker and hear a confirmation sound.
- **An elimination:** the shooter SHALL see a red marker, hear a fanfare and be told whom they eliminated.
- **Being hit:** the phone SHALL vibrate where it can, flash red at the edges, and say who hit them.
- **Being eliminated:** the screen SHALL turn dark red and show who eliminated them and a countdown to respawn.
- **Other eliminations:** everyone else SHALL see who eliminated whom.

#### Scenario: Hit
- **WHEN** Ana hits Bor without eliminating him
- **THEN** Ana sees a hit marker, and Bor's phone vibrates, flashes red and says "Hit by Ana"

#### Scenario: Elimination
- **WHEN** Ana's fourth hit eliminates Bor
- **THEN** Bor's screen shows "ELIMINATED by Ana" with a countdown, and Ana is told she eliminated Bor

### Requirement: The match screen
The match screen SHALL show:
- every player's name, colour and eliminations;
- the player's own health bar, which turns red at a quarter or less;
- the charges;
- a reload button.

The screen SHALL stay awake during play where the phone allows it.

#### Scenario: Low health
- **WHEN** a player is down to 25 health
- **THEN** their health bar is red
