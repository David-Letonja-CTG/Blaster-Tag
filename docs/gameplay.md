# Gameplay

## Before playing

- Everyone wears a **bright, single-colour T-shirt**, and every shirt is a different colour.
  Red, blue, green and yellow work best. Black, white and grey shirts don't work.
- Every phone needs **internet**: Wi-Fi or mobile data, and they don't have to share a network.
  Players can be anywhere in the house or garden.
- Play somewhere open and safe. Keep looking up while you move.

## Getting into a game

1. Open the game and enter your name. Pick your shirt colour, or tap **Scan my shirt** and fill
   the square with it.
2. Tap **Online play**. One player taps **Host game**. Their lobby shows the game's code, for
   example **4821**.
3. Everyone else finds the game under **Open games** on the Online play screen. The list shows the host's
   name and how many have joined, but never the code. Tap the game, type the code the host tells
   you, and tap **Join**.
   - **Share** in the lobby (and on the results) sends a link instead: opening it joins at once
     for a player who has set a name and shirt; otherwise it asks for them first, then fills in the
     code.
   - **Each colour plays once per game.** A game where someone already wears your colour shows
     "your colour is taken" and can't be joined: change shirt, or host your own.
   - Every player's lobby shows the code, so anyone can invite more. Up to 8 players.
4. With 2 or more in the lobby, anyone picks the eliminations to win (3, 5, 10 or 15) and taps
   **Start match**.

### Joining, screen by screen

```mermaid
stateDiagram-v2
  state "Start: name, shirt" as Start
  state "Scan my shirt" as Shirt
  state "Online play: host, open games, code" as Online
  state "Lobby: code and Share" as Lobby

  [*] --> Start
  Start --> Shirt: Scan my shirt
  Shirt --> Start: Use this colour
  Start --> Online: Online play
  Online --> Start: Back
  Online --> Lobby: Host game
  Online --> Lobby: a game's code, then Join
  [*] --> Lobby: a shared link (name and shirt set)
  [*] --> Start: a shared link (new player), then Online play
  Lobby --> Online: Leave game
```

**When a code doesn't work:** a wrong code says so and keeps the box for another try; after 20
wrong codes in a minute the phone has to wait. A full game (8) says it's full.

**Connection trouble:** a phone that loses its connection shows "reconnecting" and tries again by
itself, back into the same game. A phone that can't reach the server at all says so, and target
practice still works.

**Joining a running match:** a game with a match on can still be joined, up to 8 players. The new
player starts out eliminated and comes in 6 s later.

**Players leaving a match:** with three or more, the others play on. When only one player is left,
they see "Everyone else left · stopping in 10 s". If nobody comes back in time, the match stops and
everyone is back in the lobby.

### A match, start to end

```mermaid
stateDiagram-v2
  direction LR
  state "Lobby" as Lobby
  state "Match" as Match
  state "Match over" as Over
  [*] --> Lobby
  Lobby --> Match: Start match
  Match --> Over: someone reaches the goal
  Match --> Lobby: one player left for 10 s
  Over --> Lobby: Back to lobby
  Lobby --> [*]: Leave game
```

## In a match

| | |
|---|---|
| Aim | Point the rear camera at a shirt. The crosshair locks on, names the player and shows their health. |
| Fire | Tap anywhere. 10 charges; reload with the round arrow button, or it reloads by itself when empty (1.8 s). |
| Zoom | The scope button above reload steps 1× → 2× → 4× → 1×. Zoomed, a shirt far away fills the crosshair and can be hit. A shot does the same damage at the same rate; the price is the narrow view, with a dark scope edge. Each match starts at 1×. |
| Health | 100. A hit takes 25, so 4 hits eliminate. The bar has one segment per hit, with the number beside it. At 25 or less, your screen's edges pulse red. |
| The screen | Visor corners frame the view, and the goal ("First to 5") sits above the scores. A crown marks the leader. The reload button's ring fills as you reload. While eliminated, a ring counts down to your respawn. |
| Hit feedback | A faint ✕ as you fire, then a full ✕ and "−25" when the host confirms the hit. Eliminations within 8 s are called out: Double, Triple, Rampage. |
| Where it came from | When you're hit, a red arc at the edge points roughly toward the shooter. It uses both phones' compasses; on iPhone, allow motion access. |
| Eliminated | Out for 6 s, then back with 2 s of protection. |
| Winning | The first to reach the elimination count wins. |

## Target practice

**Target practice** on the start screen is a 60-second round alone: no shirt colour, no other
phones, no internet.
- **The drones:** three glowing drones hover around you over the camera picture.
  - With motion sensors, each drone keeps its place in the room. Turn and tilt the phone to find
    them; an arrow at the edge points to the nearest one.
  - Without sensors (a laptop, or motion access refused on iPhone), they float in front of you.
- **Shooting them:** a drone takes four hits, like a player. The blaster, charges, reload, zoom,
  markers and multi-kill callouts are the same as in a match. A destroyed drone is replaced after 0.6 s.
- **They fire back:**
  - From 3 s in, every few seconds one drone charges for 1.2 s: its eye swells, a ring closes in,
    and a whine rises. Destroy it in time and its shot never comes.
  - Otherwise you take 25, with the red flash and an arc pointing at it.
  - At 0 you're down for 3 s, then back at 100. The clock keeps running.
- **Ending a round:**
  - **Time up:** the results show drones destroyed, accuracy, times downed, and your best score on
    this phone.
  - **✕** quits at any time, with no results.

```mermaid
stateDiagram-v2
  direction LR
  state "Start" as Start
  state "Practice round" as Round
  state "Time up" as Drill
  [*] --> Start
  Start --> Round: Target practice
  Round --> Drill: 60 s up
  Round --> Start: ✕
  Drill --> Round: Again
  Drill --> Start: Back
```

## When the host leaves

If the host's phone dies, locks or leaves, the player who joined earliest takes over within a few
seconds. Scores, health and countdowns carry on. Everyone sees who is hosting now. The old host can
come back by scanning the new host's code, and keeps their scores.

## Tuning

| Value | Where |
|---|---|
| Health, damage, respawn, protection, minimum gap between hits | `RULES` in `public/js/game.js` |
| Charges, reload time, fire rate | top of `public/js/app.js` |
| Colour tolerance, lock-on share of the crosshair | top of `public/js/color.js` |
| Heartbeat, host silence, connect timeouts | top of `public/js/net/room.js` |
