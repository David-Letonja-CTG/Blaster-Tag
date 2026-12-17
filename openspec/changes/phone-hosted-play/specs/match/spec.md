## MODIFIED Requirements

### Requirement: Lobby
The lobby SHALL list every player with their name and colour, marking the player themself, the host, and players who have left. Only the host SHALL add players (spec: phone-hosting); other players' lobbies SHALL say who hosts. It SHALL offer the elimination count to win: 3, 5, 10 or 15, with 5 as the default. Any player SHALL be able to start a match, but only with at least two connected players who have colours; until then, the lobby says it is waiting for another player. A match holds at most 8 players.

#### Scenario: Alone
- **WHEN** only the host is in the lobby
- **THEN** Start is disabled and the lobby says it is waiting for another player

#### Scenario: Start
- **WHEN** two players are in the lobby and the one who is not hosting starts a match to 3
- **THEN** both phones show the match screen

#### Scenario: Ninth player
- **WHEN** a ninth player tries to join
- **THEN** they are told the game is full

### Requirement: Players leaving
A player whose phone disconnects SHALL be shown as having left. In the lobby, they SHALL disappear after 20 s. They SHALL keep their scores if they come back with the same phone. In a running match, they keep their place until the next match. A host leaving SHALL hand the host role on (spec: phone-hosting).

#### Scenario: A short drop
- **WHEN** a player's phone loses Wi-Fi for a few seconds in the lobby and rejoins by scanning the host's code
- **THEN** they are listed again as before

#### Scenario: A player drops in the lobby
- **WHEN** a player's phone loses Wi-Fi in the lobby
- **THEN** they are shown as left, and disappear after 20 s unless they rejoin

#### Scenario: A player drops in a match
- **WHEN** a player's phone loses Wi-Fi in a match
- **THEN** they are shown as left and their scores stay on the board
