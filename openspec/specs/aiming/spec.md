# aiming Specification

## Purpose
How the camera view, the crosshair and the shirt colours decide whom a player is aiming at and whether a shot hits (D2, D3).

## Requirements

### Requirement: The camera view
During a match, the phone SHALL show the rear camera filling the screen, with a circular crosshair in the middle sized to about a fifth of the screen's shorter side.

#### Scenario: Match start
- **WHEN** a match starts
- **THEN** each phone shows its rear camera with the crosshair

#### Scenario: No camera
- **WHEN** the camera cannot be opened (permission refused, or a page that is not https)
- **THEN** the phone says why and how to fix it

### Requirement: Lock-on
Several times a second the phone SHALL read the camera picture inside the crosshair circle. When at least a fifth of the circle matches one opponent's shirt colour, the crosshair SHALL lock on. It turns solid in that colour, and a tag below it shows that player's name and a bar of their remaining health. When several opponents match, the one covering the most of the circle SHALL count. The player's own colour and opponents who are eliminated SHALL never lock.

A pixel SHALL match a shirt colour when its hue is within 20° of the shirt's hue and its saturation and brightness are high enough for that shirt: shade and light change brightness more than hue.

#### Scenario: A blue shirt in the crosshair
- **WHEN** a blue-shirted opponent fills the crosshair
- **THEN** the crosshair locks on and shows their name

#### Scenario: Health on the tag
- **WHEN** the crosshair locks on an opponent with 50 health
- **THEN** the tag's health bar is half full

#### Scenario: A grey wall
- **WHEN** the crosshair shows a grey wall
- **THEN** nothing locks

#### Scenario: Just an edge
- **WHEN** only a thin edge of a shirt is inside the circle
- **THEN** nothing locks

#### Scenario: Eliminated opponent
- **WHEN** the crosshair shows an opponent who is eliminated
- **THEN** nothing locks

### Requirement: A shot hits who is under the crosshair
When a player fires, the phone SHALL read the crosshair at that moment, the same way as for lock-on. If an opponent is under it, the phone SHALL claim a hit on that opponent. The match authority SHALL decide whether the claim counts (spec: match).

#### Scenario: Firing on lock
- **WHEN** a player fires while locked on an opponent
- **THEN** a hit on that opponent is claimed

#### Scenario: Firing at nothing
- **WHEN** a player fires with nothing under the crosshair
- **THEN** no hit is claimed and the shot is only heard
