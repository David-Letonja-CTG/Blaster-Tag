# look Specification

## Purpose
How the menus and the match screen look: a toy sci-fi style (neon grid, cut corners, a visor over the camera) that stays smooth over live video and calm when the phone asks for reduced motion.

## Requirements

### Requirement: Menu style
The menus SHALL share one sci-fi style over a moving neon grid background: cut-corner panels and buttons, a glowing logo, section headings with a rule, and player rows marked with a stripe in the player's shirt colour. Every control SHALL keep its current place and purpose. Decorative motion SHALL stop when the phone asks for reduced motion.

#### Scenario: The lobby
- **WHEN** three players are in the lobby
- **THEN** each row shows a stripe in that player's shirt colour, their name, and the host badge on the host

#### Scenario: Reduced motion
- **WHEN** the phone asks for reduced motion
- **THEN** the grid, the logo and the buttons do not animate

### Requirement: Match visor
During a match the screen SHALL be framed like a visor:
- corner brackets;
- a segmented reticle that tightens and takes the target's colour when it locks;
- the goal (eliminations to win) at the top;
- health as segments, one per hit it can take, with the number beside them;
- the charges with a count;
- a reload button that fills as the reload runs.

Effects over the camera picture SHALL animate only by moving, scaling or fading, so the camera stays smooth.

#### Scenario: After two hits
- **WHEN** a player has taken two hits of 25
- **THEN** their health shows 50 with two of four segments lit

#### Scenario: The goal
- **WHEN** a match to 5 starts
- **THEN** the top of the screen says "First to 5"

#### Scenario: Reloading
- **WHEN** a player taps reload
- **THEN** the reload button's ring fills over the reload time

### Requirement: Eliminated and results
While eliminated, the countdown SHALL show on a ring that empties until respawn. The results SHALL rank the players by eliminations, and mark the winner with a crown.

#### Scenario: Respawn ring
- **WHEN** a player is eliminated with 6 s to respawn
- **THEN** the ring empties over those 6 s around the countdown number

#### Scenario: Ranked results
- **WHEN** Ana wins 5–2 over Bor
- **THEN** Ana is ranked 1 with a crown, and Bor 2
