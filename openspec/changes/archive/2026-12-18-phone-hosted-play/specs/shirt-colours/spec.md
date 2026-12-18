## MODIFIED Requirements

### Requirement: Choosing a shirt colour
Before hosting or joining a game, a player SHALL enter a name of up to 16 characters and choose a shirt colour. The colour can come from eight presets (red, orange, yellow, green, cyan, blue, purple and pink) or from a scan. A player SHALL NOT be able to host or join without a colour. An empty name SHALL become "Player". The name and colour SHALL be remembered on the phone for next time.

#### Scenario: A preset
- **WHEN** a player types "Ana", taps the red preset and hosts
- **THEN** the lobby lists Ana with a red dot

#### Scenario: No colour yet
- **WHEN** a player has not chosen a colour
- **THEN** Host game and Join game are disabled

#### Scenario: Coming back
- **WHEN** a player who played before opens the game again
- **THEN** their name and colour are already chosen, and they only pick Host game or Join game
