# phone-hosting Specification

## Purpose
Matches with no server: one phone hosts over WebRTC on the shared Wi-Fi, others join by scanning QR codes, and another phone takes over if the host leaves.

## Requirements

### Requirement: Hosting a game
After choosing a name and shirt colour, a player SHALL be able to **Host game** or **Join game**. The host's phone SHALL run the match for everyone (D3), with no server and no internet. The host's lobby SHALL offer **Add player**.

#### Scenario: A new game
- **WHEN** a player taps Host game
- **THEN** their lobby lists them as host and offers Add player

#### Scenario: Offline
- **WHEN** the phones have Wi-Fi but no internet
- **THEN** hosting and joining work as usual

### Requirement: Joining by QR codes
Adding a player SHALL take two scans:
1. The host taps **Add player** and their phone shows a QR code.
2. The joiner taps **Join game**, scans it, and their phone shows a reply QR code.
3. The host taps **Scan reply** and scans the reply.

Each code made by Add player SHALL be good for one joiner. If no link opens within 15 s of the host scanning the reply, the host's phone SHALL say that the phones could not connect, that they must be on the same Wi-Fi, and that guest Wi-Fi often blocks this, and offer to try again. The joiner cannot see when the host scans, so the joiner's phone SHALL say the same once it has waited 45 s with its reply showing. Players SHALL be added in the lobby and on the results screen, not during a match. A phone SHALL NOT scan a code that is not a Blaster Tag code; it SHALL say so and keep scanning.

#### Scenario: Two scans
- **WHEN** the joiner scans the host's code and the host scans the joiner's reply
- **THEN** both lobbies list both players

#### Scenario: A different QR code
- **WHEN** the joiner scans a QR code of a web address
- **THEN** their phone says it is not a Blaster Tag code and keeps scanning

#### Scenario: Different networks
- **WHEN** the joiner's phone is on mobile data and the host's is on Wi-Fi
- **THEN** 15 s after scanning the reply the host's phone says they could not connect and why, and the joiner's phone says so too once its 45 s are up

#### Scenario: Rejoining after a drop
- **WHEN** a player whose phone dropped scans the host's new code again
- **THEN** they are back with their scores

### Requirement: Everyone linked to everyone
Once a phone has joined, it SHALL be linked to every other player's phone, through the host and without more scans. Every phone SHALL keep the latest match state from the host.

#### Scenario: A third player
- **WHEN** a third player joins a host who has one player already
- **THEN** the two players become linked to each other without scanning

### Requirement: The host leaving
When the host's phone disconnects, or nothing is heard from it for 4 s, the remaining player who joined earliest SHALL become host. The match SHALL go on from the last state: phase, health, scores and respawn countdowns. Every phone SHALL say who is hosting now. The old host SHALL be shown as having left, and SHALL be able to rejoin by scanning the new host's code, keeping their scores. If two phones claim the host role, the one that joined earlier SHALL keep it.

#### Scenario: The host's phone dies mid-match
- **WHEN** the host's phone goes off during a match between three players
- **THEN** within a few seconds the earliest remaining player hosts, the scores are unchanged, and the match goes on

#### Scenario: The host leaves the lobby
- **WHEN** the host closes the game in the lobby
- **THEN** another player becomes host and can add players

#### Scenario: Only one player left
- **WHEN** the host leaves a match of two
- **THEN** the remaining player becomes host of a lobby of one, which waits for another player

#### Scenario: The old host comes back
- **WHEN** the old host's links return after a new host took over
- **THEN** the old host becomes a player under the new host and keeps their scores

### Requirement: The host's screen stays on
The host's phone SHALL keep its screen on during the lobby and matches where the phone allows it. The lobby SHALL tell the host that the game moves to another phone if theirs locks or leaves.

#### Scenario: Host hint
- **WHEN** a player hosts
- **THEN** the lobby tells them to keep the game open
