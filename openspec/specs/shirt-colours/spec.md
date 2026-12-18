# shirt-colours Specification

## Purpose
How a player tells the game which colour their T-shirt is, so that others can hit them (D2).

## Requirements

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

### Requirement: Scanning a shirt
The player SHALL be able to scan their shirt with the camera, using either the selfie or the rear camera, by filling a square on screen with it. The scan SHALL take the average colour of the clearly coloured pixels in the square. It SHALL be refused, with the hint "Not one clear colour — get closer", when less than about a third of the square is clearly coloured, or when the colours spread widely around the colour wheel.

#### Scenario: A red shirt fills the square
- **WHEN** the square shows a red shirt, partly in shade
- **THEN** the scan offers a red colour to use

#### Scenario: A grey shirt
- **WHEN** the square shows a grey, black or white shirt
- **THEN** the scan offers no colour

#### Scenario: A striped shirt
- **WHEN** the square shows red, green and blue stripes
- **THEN** the scan offers no colour

### Requirement: Telling shirts apart
When a player's shirt colour is close to another connected player's colour on the colour wheel (less than 35° apart), that player's lobby SHALL warn them that the game may mix the two players up and suggest swapping shirts. Players SHALL still be able to start the match.

#### Scenario: Red and pink
- **WHEN** one player wears red and another wears a pink close to red
- **THEN** both lobbies show the warning naming the other player

#### Scenario: Red and blue
- **WHEN** players wear red and blue
- **THEN** no warning is shown

### Requirement: Changing name or shirt
From the lobby, a player SHALL be able to change their name and shirt colour. The new colour SHALL apply to everyone's aiming at once.

#### Scenario: Swapping shirts
- **WHEN** a player changes their colour from red to green in the lobby
- **THEN** every lobby shows their green dot
