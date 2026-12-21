## MODIFIED Requirements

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
