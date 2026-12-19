# phone-hosting Specification

## Purpose
Matches between phones on any network: one phone hosts and runs the match, others find it in the open games list and join with its 4-digit code or a shared link, the game's server only relays, and another phone takes over if the host leaves.

## Requirements

### Requirement: Hosting a game
The start screen SHALL hold only the name, the shirt colour, **Online play** and **Target practice**. After choosing a name and shirt colour, **Online play** SHALL open a screen of its own where a player SHALL be able to **Host game** or join an open game, and go **Back**. The host's phone SHALL run the match for everyone (D3); the game's server SHALL only pass messages between the phones and list the open games, and SHALL NOT run match rules. Hosting SHALL give the game a 4-digit code, shown large in the host's lobby with **Share**. Hosting needs a connection to the game's server.

#### Scenario: A new game
- **WHEN** a player taps Host game
- **THEN** their lobby lists them as host and shows the game's 4-digit code and Share

#### Scenario: Offline
- **WHEN** a player taps Host game and their phone can't reach the game's server
- **THEN** the phone says matches need internet and that target practice works without it

### Requirement: The host leaving
When the host's phone disconnects, or nothing is heard from it for 4 s, the remaining player who joined earliest SHALL become host. The match SHALL go on from the last state: phase, health, scores and respawn countdowns. Every phone SHALL say who is hosting now. The game SHALL keep its code. The old host SHALL be shown as having left, and SHALL be able to come back as a player with the same code, keeping their scores. If two phones claim the host role, the one that joined earlier SHALL keep it.

#### Scenario: The host's phone dies mid-match
- **WHEN** the host's phone goes off during a match between three players
- **THEN** within a few seconds the earliest remaining player hosts, the scores are unchanged, and the match goes on

#### Scenario: The host leaves the lobby
- **WHEN** the host closes the game in the lobby
- **THEN** another player becomes host, the lobby shows the same code, and others can still join with it

#### Scenario: Only one player left
- **WHEN** the host leaves a match of two
- **THEN** the remaining player becomes host, and 10 s later the match stops into a lobby of one, which waits for another player

#### Scenario: The old host comes back
- **WHEN** the old host's phone comes back after a new host took over
- **THEN** the old host becomes a player under the new host and keeps their scores

### Requirement: The host's screen stays on
The host's phone SHALL keep its screen on during the lobby and matches where the phone allows it. The lobby SHALL tell the host that the game moves to another phone if theirs locks or leaves.

#### Scenario: Host hint
- **WHEN** a player hosts
- **THEN** the lobby tells them to keep the game open

### Requirement: Open games
The Online play screen SHALL list the games being hosted right now, on any network: each with its name (the host's name), its number of players, and whether a match is on, newest first. The list SHALL refresh by itself every few seconds while that screen shows. The list SHALL NOT show the games' codes. A game where someone already wears the player's shirt colour SHALL be marked as such and SHALL NOT be chosen. When there are none, it SHALL say so and suggest hosting. When the phone can't reach the game's server, it SHALL say that matches need internet.

#### Scenario: A game appears
- **WHEN** a player in another room taps Host game
- **THEN** within a few seconds every other phone's Online play screen lists their game with 1 player

#### Scenario: A match is on
- **WHEN** a hosted game starts a match
- **THEN** its entry in the list says a match is on, and it can still be joined

#### Scenario: My colour is taken
- **WHEN** a player in a blue shirt looks at a game where someone wears blue
- **THEN** its entry says their colour is taken, and tapping it says why instead of asking for the code

#### Scenario: Nobody hosts
- **WHEN** no game is open
- **THEN** the list says there are no games yet and suggests hosting one

### Requirement: Joining with a code
Tapping a game in the list SHALL ask for its 4-digit code. A player SHALL also be able to type a code without choosing from the list. A right code SHALL put the player in that game's lobby, or in its running match where they start out waiting to respawn. A wrong code SHALL say so and let them try again. After 20 wrong codes within a minute from one network address, the server SHALL refuse more tries from it for the rest of that minute. A game SHALL hold at most 8 players. Joining SHALL need a name and a shirt colour, and each colour SHALL play once per game: the host's phone SHALL refuse a new player whose colour matches one already in the game (the same preset, or a scanned colour within 20° of hue), and the player SHALL be told to change shirt. The 8 preset colours SHALL all count as different.

#### Scenario: The right code
- **WHEN** a player on mobile data taps a game on the list and types its code
- **THEN** both phones list both players, and either can start the match

#### Scenario: A wrong code
- **WHEN** a player types a code that belongs to no open game
- **THEN** the phone says no game has that code and keeps the code box open

#### Scenario: Joining a running match
- **WHEN** a player joins with the code while a match is on
- **THEN** they enter the match waiting to respawn, as a late joiner

#### Scenario: The same colour
- **WHEN** a player in a red shirt types the code of a game where someone wears red
- **THEN** the phone says each colour plays once per game, and they are not in the game

#### Scenario: Guessing
- **WHEN** a phone tries 21 wrong codes within a minute
- **THEN** it is told to wait before trying again

### Requirement: Sharing a game
The host's lobby SHALL offer **Share**, which sends a link to the game with its code through the phone's share sheet, or copies the link where there is none. Opening the link SHALL open Blaster Tag with the code filled in. A player who already has a name and colour SHALL join at once; others SHALL join once they have chosen them.

#### Scenario: A shared link
- **WHEN** the host shares the link in a chat and a friend with a name and colour opens it
- **THEN** the friend's phone opens the game and joins that game's lobby

#### Scenario: A new player opens the link
- **WHEN** someone who never played opens a shared link
- **THEN** the game asks for their name and colour, then Online play shows the code filled in, and they join with Join

#### Scenario: A stale link
- **WHEN** a player opens a link whose game has ended
- **THEN** the phone says no game has that code

### Requirement: Staying connected
A phone whose connection to the game's server drops SHALL reconnect by itself and return to its game as the same player, keeping their scores, while the game is still open. While it is reconnecting, it SHALL say so. A game SHALL stay open for 60 s after its last player leaves, so a short drop doesn't end it.

#### Scenario: A short drop
- **WHEN** a player's phone loses its connection for a few seconds during a match
- **THEN** it reconnects by itself and the player is back in the match with their scores

#### Scenario: The last player drops
- **WHEN** a host alone in the lobby loses the connection for 10 s
- **THEN** their phone reconnects into the same game, with the same code
