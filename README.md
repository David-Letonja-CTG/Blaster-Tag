# Blaster Tag

Laser tag with phone cameras. Everyone wears a bright, single-colour T-shirt, opens the game, and
walks around for real. Point the camera at another player's shirt and tap to fire your blaster.

**Play:** <https://blaster-tag.138-2-144-201.sslip.io/>

One phone hosts. The others see the game in the open games list and join with its 4-digit code, or
open a shared link. Phones can be anywhere in the house, on Wi-Fi or mobile data. If the host's
phone leaves, another phone takes over and the match goes on. Add it to the home screen to keep it
like an app; target practice works offline.

<p>
  <img src="docs/media/match.webp" width="260" alt="A match: the crosshair locks onto a player's red shirt, hits, and eliminates them">
  <img src="docs/media/zoom.webp" width="260" alt="A far shot: a red shirt across a long room is too small to lock on, the player zooms to 2×, locks on and eliminates them">
  <img src="docs/media/practice.webp" width="260" alt="Target practice: drones hover in the room and are shot down">
</p>

*Simulated play: a rendered room fed to the game as its camera, played by a script. See
[how these are made](docs/architecture.md#gameplay-videos).*

## How to play

1. Everyone opens the game, enters a name and picks their shirt colour. **Scan my shirt** matches
   your real shirt best.
2. Everyone taps **Online play**, and one player taps **Host game**. Their lobby shows the game's code, like **4821**, and a
   **Share** button that sends a link.
3. The others tap the game in **Open games**, type the code and tap **Join**, or just open the
   shared link. Up to 8 players.
4. Pick the eliminations to win, then **Start match**. Spread out!
5. When a shirt fills the crosshair, it locks on and shows the player's name. Tap anywhere to fire.
   4 hits eliminate a player, and they're back 6 seconds later.

**Tips:**
- Each colour plays once per game, and the lobby warns when two look alike.
- Black, white and grey shirts don't work.
- Avoid backgrounds the same colour as a shirt.
- Matches need internet on every phone; a weak spot only pauses that phone until it reconnects.
- Play somewhere open and safe, and look up while you move.

More in [docs/gameplay.md](docs/gameplay.md).

## Develop

```bash
npm install
npx playwright install chromium   # once, for the e2e test
npm test                          # unit tests
npm run e2e                       # three headless phones: host, join by code and link, play, the host leaves
npm run dev                       # the game and its server over https on the Wi-Fi, to try on phones
```

`npm run dev` makes its own certificate, so each phone warns once:
- **Android:** tap "Advanced", then "Proceed".
- **iPhone:** tap "Show Details", then "visit this website".

Pushing runs the tests; publishing a GitHub Release puts it online ([docs/hosting.md](docs/hosting.md)).

- How it is built: [docs/architecture.md](docs/architecture.md)
- Decisions: [docs/decisions.md](docs/decisions.md)
- Specs and changes: `openspec/`
- Guide for coding agents: [CLAUDE.md](CLAUDE.md)

No one to play with? **Target practice** on the start screen is a round alone against drones.

## Credits

The blaster is from [Kenney](https://www.kenney.nl)'s *Blaster Kit* (CC0).
