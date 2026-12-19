# Product Vision

## The pitch

**Laser tag with the phone you already have.** Friends put on bright T-shirts in different colours,
open one web page, and run around a park, a garden or an office. Your phone's camera is your
scope: aim at a friend's shirt and tap to fire your blaster. Four hits and they're out for a few
seconds. The first to reach the elimination count wins.

## What makes it fun

- **You really move.** You run, hide and flank, with real cover and real sprints. The phone only
  adds the blaster.
- **Instant to start.** Players open a page, pick a shirt colour, and start. There are no
  accounts, no app store and no equipment.
- **Readable feedback.** The crosshair locks on and names the player you're aiming at. A hit
  marker and sound confirm a hit. The player who was hit gets a buzz and a red flash.
- **Short rounds.** A match to 5 eliminations takes a few minutes. Players set the next one in
  the lobby.

## Principles

1. **Fun first, then simple.** A small, robust game beats a clever fragile one.
2. **Works on any phone browser** (D1): iPhone Safari and Android Chrome.
3. **Safe and friendly** (D5): blasters, not guns, and reminders to play somewhere open.
4. **Honest hits** (D2, D3): a hit happens when the shirt is really under the crosshair. Players
   should feel it is fair.

## Roadmap

| Step | What | State |
|---|---|---|
| 0.1 | Shirt-colour hits, a laptop serves the game over Wi-Fi, free-for-all to N eliminations | done |
| 0.2 | Phone-hosted: one phone hosts and others join by QR code, the host role moves on if the host leaves, installable offline from GitHub Pages | done: played on real phones |
| 0.3 | Open games: hosted games are listed for everyone; join with a 4-digit code or a shared link, from any network; QR codes gone; the game moves to its own server | built (`online-lobbies`) |
| later | Teams and team colours, game modes (capture the flag, last one standing), power-ups, person detection on top of colour, more blasters | ideas |

## Non-goals

- Playing with strangers, or with players who can't see each other (the list shows games, but a
  code is still needed to join).
- Accounts, cloud saves, global leaderboards.
- Realistic weapons.
