## REMOVED Requirements

### Requirement: Published on GitHub Pages
**Reason**: The game needs its own server for open games and matches, which also serves the game; the owner wants it on their VM like their other game.
**Migration**: Open the new address and install the game again from there; the owner doesn't need the Pages site, which is turned off.

## ADDED Requirements

### Requirement: Served by the game's own server
The game SHALL be served at `https://blaster-tag.138-2-144-201.sslip.io/` by the game's own server, which also runs its open games and rooms. A published release SHALL go live there after the tests pass; merging alone SHALL NOT change the live game. If a new version doesn't answer its health check, the previous version SHALL be put back. The game's GitHub Pages site SHALL be turned off.

#### Scenario: A release
- **WHEN** the owner publishes a release whose commit passed the tests
- **THEN** within minutes the site serves the new version and its rooms work

#### Scenario: A broken release
- **WHEN** a new version never answers its health check
- **THEN** the previous version is running again

#### Scenario: The old address
- **WHEN** someone opens the game's old GitHub Pages address
- **THEN** there is no game there any more

## MODIFIED Requirements

### Requirement: Installable and offline
The game SHALL be installable to the home screen (manifest with a name, icons, standalone display, portrait orientation). After one visit with internet, it SHALL open with no internet, from the home screen and in the browser, and target practice SHALL be fully playable. Hosting and joining SHALL need internet, and without it the game SHALL say so. A new version SHALL be picked up on a later start with internet.

#### Scenario: Offline start
- **WHEN** a phone that opened the game once starts it in airplane mode
- **THEN** the game opens, target practice plays, and the open games say matches need internet

#### Scenario: Update
- **WHEN** a new version was published and the phone opens the game with internet
- **THEN** the new version is used on the next start at the latest
