# installable-app Specification

## Purpose
The game as an installable web app: published as static files, kept on the phone after one visit, and playable offline, with updates picked up on a later start.

## Requirements

### Requirement: Published on GitHub Pages
The game SHALL be published to GitHub Pages from the repository's `main` branch after the tests pass. It SHALL be reachable at one https address that phones can open directly.

#### Scenario: A push to main
- **WHEN** a change is merged to main and the tests pass
- **THEN** the Pages address serves the new version within minutes

#### Scenario: Failing tests
- **WHEN** the tests fail on main
- **THEN** the published game stays as it was

### Requirement: Installable and offline
The game SHALL be installable to the home screen (manifest with a name, icons, standalone display, portrait orientation). After one visit with internet, it SHALL open and be fully playable with no internet, both from the home screen and in the browser. A new version SHALL be picked up on a later start with internet.

#### Scenario: Offline start
- **WHEN** a phone that opened the game once starts it in airplane mode with Wi-Fi on
- **THEN** the game opens and can host or join

#### Scenario: Update
- **WHEN** a new version was published and the phone opens the game with internet
- **THEN** the new version is used on the next start at the latest
