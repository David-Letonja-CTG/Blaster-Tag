## REMOVED Requirements

### Requirement: Serving the game on the Wi-Fi
**Reason**: The game is published on GitHub Pages and works offline (spec: installable-app); a laptop is no longer needed to play.
**Migration**: Open the Pages address once. Developers use `npm run dev` to try unpublished changes on phones.

### Requirement: The server runs the match
**Reason**: The hosting phone runs the match (spec: phone-hosting).
**Migration**: One phone taps Host game; the others join by QR.
