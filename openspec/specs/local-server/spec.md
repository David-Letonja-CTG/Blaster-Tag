# local-server Specification

## Purpose
How phones on one Wi-Fi reach the game: a laptop on the same network serves the game and runs the match (D4).

## Requirements

### Requirement: Serving the game on the Wi-Fi
A laptop SHALL serve the game over https on the local network, with a certificate it makes itself for its own addresses. Phones only allow the camera on secure pages. On start, the server SHALL print the address for phones and a QR code of it. It SHALL keep the certificate between starts, so phones accept the warning only once, and make a new one when its addresses change.

#### Scenario: Start
- **WHEN** the server starts on a laptop on home Wi-Fi
- **THEN** it prints `https://<laptop address>:8443/` and a QR code

### Requirement: The server runs the match
The server SHALL be the match authority for every phone connected to it (spec: match). It SHALL send everyone the match state whenever it changes, and relay hit and shot events. A phone that reconnects SHALL keep its identity, because the phone remembers it.

#### Scenario: A reconnect
- **WHEN** a phone loses its connection and gets it back
- **THEN** it rejoins as the same player without the join screen
