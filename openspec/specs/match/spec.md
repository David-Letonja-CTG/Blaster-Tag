# match Specification

## Purpose
The rules of a match: the lobby, health, respawns, scoring and the win. One authority applies them for everyone (D3).

## Requirements

### Requirement: Lobby
The lobby SHALL list every player with their name and colour, marking the player themself, the host, and players who have left. It SHALL show the game's 4-digit code and offer **Share** to every player, so anyone in the game can bring in more (spec: phone-hosting). Other players' lobbies SHALL say who hosts. It SHALL offer the elimination count to win: 3, 5, 10 or 15, with 5 as the default. Any player SHALL be able to start a match, but only with at least two connected players who have colours; until then, the lobby says it is waiting for another player. A match holds at most 8 players. Changing shirt from the lobby SHALL NOT offer a colour another player in the game wears (spec: phone-hosting).

#### Scenario: Alone
- **WHEN** only the host is in the lobby
- **THEN** Start is disabled and the lobby says it is waiting for another player, showing the code to give out

#### Scenario: Start
- **WHEN** two players are in the lobby and the one who is not hosting starts a match to 3
- **THEN** both phones show the match screen

#### Scenario: Changing to a worn colour
- **WHEN** a player opens Name or shirt in a lobby where Ana wears red
- **THEN** the red tile is greyed out with Ana's name and can't be chosen

#### Scenario: A full game
- **WHEN** a ninth player tries to join
- **THEN** they are told the game is full

### Requirement: Health and hits
Every player SHALL start a match with 100 health. Each accepted hit SHALL take 25. The authority SHALL refuse a hit claim when:
- the match is not running;
- the shooter or the target is eliminated;
- the target is in spawn protection;
- the shooter claims a target that is themself;
- the claim comes less than 0.25 s after the same shooter's last accepted hit.

#### Scenario: Four hits
- **WHEN** a player takes four accepted hits
- **THEN** they are eliminated and the shooter gains one elimination

#### Scenario: Hitting the eliminated
- **WHEN** a hit is claimed on an eliminated player
- **THEN** it is refused

#### Scenario: Too fast
- **WHEN** a shooter claims two hits 0.01 s apart
- **THEN** only the first counts

### Requirement: Respawn and protection
An eliminated player SHALL respawn with full health 6 s after the elimination. For 2 s after a respawn, and for 2 s after a match starts, the player SHALL NOT be hit.

#### Scenario: Back in the game
- **WHEN** 6 s pass after an elimination
- **THEN** the player is back with 100 health and cannot be hit for 2 s

### Requirement: Winning and the next match
The first player to reach the elimination count SHALL win, ending the match on every phone. The results SHALL name the winner and list everyone's eliminations and deaths, best first. Any player SHALL be able to return everyone to the lobby. A new match SHALL reset everyone's health and scores and drop players who have left.

#### Scenario: Winning
- **WHEN** Ana reaches 3 eliminations in a match to 3
- **THEN** every phone shows that Ana wins, with the scores

#### Scenario: Next match
- **WHEN** a player taps Back to lobby
- **THEN** every phone returns to the lobby

### Requirement: Players leaving
A player whose phone disconnects SHALL be shown as having left. In the lobby, they SHALL disappear after 20 s. They SHALL keep their scores if they come back with the same phone, by reconnecting or by joining with the code again. In a running match, they keep their place until the next match. When fewer than two connected players are left in a match for 10 s, the match SHALL stop and every phone SHALL return to the lobby, saying why; until then, the remaining player SHALL see the countdown. A match of three or more SHALL go on when one player leaves. A host leaving SHALL hand the host role on (spec: phone-hosting). **Leave game** SHALL take the player out at once.

#### Scenario: A short drop
- **WHEN** a player's phone loses its connection for a few seconds in the lobby
- **THEN** it reconnects by itself and they are listed again as before

#### Scenario: A player drops in the lobby
- **WHEN** a player's phone loses its connection in the lobby and does not come back
- **THEN** they are shown as left, and disappear after 20 s

#### Scenario: A player drops in a match
- **WHEN** a player's phone loses its connection in a match of three
- **THEN** they are shown as left, their scores stay on the board, and the other two play on

#### Scenario: One of two leaves
- **WHEN** one of two players leaves a match and doesn't come back
- **THEN** the other sees a 10 s countdown, and then the match stops and they are back in the lobby

#### Scenario: Back in time
- **WHEN** one of two players drops out of a match and reconnects within 10 s
- **THEN** the match goes on with their health and scores
