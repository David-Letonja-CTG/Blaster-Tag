## ADDED Requirements

### Requirement: Zoom
The match screen SHALL offer a zoom button. Each tap SHALL step the view from 1× to 2× to 4× and back to 1×, and the button SHALL show the step. Zooming SHALL magnify the camera picture around the crosshair, while the crosshair keeps its size on screen; lock-on and shots SHALL read the magnified picture, so a shirt far away fills more of the crosshair. A zoomed shot SHALL do the same damage at the same rate as any other. While zoomed, the screen SHALL show a dark scope edge. In target practice the zoom SHALL magnify the room and the drones the same way. The zoom SHALL go back to 1× when the match screen is left and when a practice round starts or ends.

#### Scenario: A far shirt
- **WHEN** an opponent stands so far away that their shirt covers too little of the crosshair to lock on, and the player zooms to 2×
- **THEN** the crosshair locks on them, and a shot hits for the usual damage

#### Scenario: Stepping through
- **WHEN** a player taps the zoom button three times
- **THEN** the view goes to 2×, then 4×, then back to 1×, and the button shows each step

#### Scenario: Zoom in practice
- **WHEN** a player zooms to 2× in target practice
- **THEN** the drones look twice as big and twice as far from the crosshair

#### Scenario: The match ends
- **WHEN** a match ends while a player is zoomed
- **THEN** their next match starts at 1×
