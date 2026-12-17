# Blaster Tag

Laser tag with phone cameras. Everyone wears a bright, single-colour T-shirt, opens the game in
the phone browser and walks around for real. Point the camera at another player's shirt and tap to
fire your blaster.

Everything runs on your own Wi-Fi. A laptop runs a small server, and the phones open its address.
No internet, accounts or app store needed.

## Run it

```bash
npm install      # once
npm start
```

The server prints an `https://192.168.x.x:8443/` address and a QR code. On every phone on the same
Wi-Fi, open that address.

The server makes its own certificate, so each phone warns about it once:

- **Android/Chrome:** tap "Advanced", then "Proceed".
- **iPhone/Safari:** tap "Show Details", then "visit this website".

Phones only allow the camera on `https://` pages, so this step can't be skipped. If the laptop's
firewall asks, allow Node on private networks.

## Play

1. Enter your name and pick your shirt colour. You can also tap **Scan my shirt** and fill the
   square with your shirt, using the selfie camera or a friend's help. Scanning matches your real
   shirt better than the presets do.
2. In the lobby, choose how many eliminations win and press **Start match**. Then spread out.
3. When another player's shirt fills enough of the crosshair, the crosshair locks on and shows
   their name. Tap anywhere to fire.
4. Each hit takes 25 HP, so 4 hits eliminate a player. They come back after 6 seconds and can't be
   hit for 2 seconds after that. You have 10 shots, and you reload with ⟳ or when the blaster is
   empty.
5. The first player to reach the elimination count wins.

**Tips**

- Shirts must have clearly different colours: red, blue, green and yellow work best. The lobby
  warns you when two shirts look alike.
- Black, white and grey shirts can't be told apart from the background, so they don't work.
- Avoid playing next to walls, cars or posters in the same colour as someone's shirt.
- Play somewhere open and safe, and keep looking up while you walk.

## How it works

| Part | File |
|---|---|
| HTTPS server, WebSocket at `/ws`, certificate, QR code | `src/server.js` |
| Match rules (health, respawn, scores, win) | `src/game.js` |
| Shirt-colour detection: the pixels under the crosshair, in HSV | `public/js/color.js` |
| Screens, camera, firing, HUD | `public/js/app.js` |
| Synthesized blaster sounds | `public/js/sound.js` |

Each shooter's phone decides whether the shot hit, by checking whether enough of the crosshair
circle is a player's shirt colour. The server then checks the hit and applies it: the shooter and
target must be alive, the target must be out of spawn protection, and one shooter's hits can't come
faster than 4 per second. This is fine for friends playing together, but it is not built to stop
cheating.

```bash
npm test         # unit tests for the colour detection and the match rules
```
