# Blaster Tag

Laser tag with phone cameras. Everyone wears a bright, single-colour T-shirt, opens the game, and
walks around for real. Point the camera at another player's shirt and tap to fire your blaster.

**Play:** <https://david-letonja-ctg.github.io/Blaster-Tag/>

One phone hosts, and the others join by scanning QR codes. Phones talk to each other directly over
the Wi-Fi: there is no server, and no internet is needed once the game has been opened once. Add it
to the home screen and it works offline. If the host's phone leaves, another phone takes over and
the match goes on.

<p>
  <img src="docs/media/match.webp" width="260" alt="A match: the crosshair locks onto a player's red shirt, hits, and eliminates them">
  <img src="docs/media/practice.webp" width="260" alt="Target practice: drones hover in the room and are shot down">
</p>

*Simulated play: a rendered room fed to the game as its camera, played by a script. See
[how these are made](docs/architecture.md#gameplay-videos).*

## How to play

1. Everyone joins the **same Wi-Fi**. A phone's hotspot works too.
2. Everyone opens the game, enters a name and picks their shirt colour. **Scan my shirt** matches
   your real shirt best.
3. One player taps **Host game**, and the others tap **Join game**. For each new player:
   - The host taps **＋ Add player**.
   - The new player scans the host's code.
   - The host taps **Scan reply** and scans the new player's code.
4. Pick the eliminations to win, then **Start match**. Spread out!
5. When a shirt fills the crosshair, it locks on and shows the player's name. Tap anywhere to fire.
   4 hits eliminate a player, and they're back 6 seconds later.

**Tips:**
- Use clearly different shirt colours. The lobby warns when two look alike.
- Black, white and grey shirts don't work.
- Avoid backgrounds the same colour as a shirt.
- Guest Wi-Fi often stops phones from seeing each other.
- Play somewhere open and safe, and look up while you move.

More in [docs/gameplay.md](docs/gameplay.md).

## Develop

```bash
npm install
npx playwright install chromium   # once, for the e2e test
npm test                          # unit tests
npm run e2e                       # three headless phones: host, join, play, the host leaves
npm run dev                       # https on the Wi-Fi to try changes on phones
```

`npm run dev` makes its own certificate, so each phone warns once:
- **Android:** tap "Advanced", then "Proceed".
- **iPhone:** tap "Show Details", then "visit this website".

Pushing to `main` runs the tests and publishes to GitHub Pages.

- How it is built: [docs/architecture.md](docs/architecture.md)
- Decisions: [docs/decisions.md](docs/decisions.md)
- Specs and changes: `openspec/`
- Guide for coding agents: [CLAUDE.md](CLAUDE.md)

No one to play with? **Target practice** on the start screen is a round alone against drones.

## Credits

The blaster is from [Kenney](https://www.kenney.nl)'s *Blaster Kit* (CC0).
