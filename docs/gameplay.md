# Gameplay

## Before playing

- Everyone wears a **bright, single-colour T-shirt**, and every shirt is a different colour.
  Red, blue, green and yellow work best. Black, white and grey shirts don't work.
- All phones join the **same Wi-Fi**. No internet is needed once the game has been opened once.
  Guest networks that keep devices apart won't work. A phone's hotspot works: everyone joins it.
- Play somewhere open and safe. Keep looking up while you move.

## Getting into a game

1. Open the game and enter your name. Pick your shirt colour, or tap **Scan my shirt** and fill
   the square with it.
2. One player taps **Host game**. Everyone else taps **Join game**.
3. For each new player:
   - The host taps **＋ Add player**, and a QR code appears.
   - The new player scans it, and their phone shows a reply code.
   - The host taps **Scan reply** and scans that.

   It takes two scans per player. Once in, players are linked to each other automatically.
4. Anyone picks the eliminations to win (3, 5, 10 or 15) and taps **Start match**.

### Joining, screen by screen

```mermaid
stateDiagram-v2
  state "Start: name and shirt" as Start
  state "Scan my shirt" as Shirt
  state "Scan the host's code" as ScanInvite
  state "Show my reply code" as Reply
  state "Lobby" as Lobby
  state "Show the invite code" as Invite
  state "Scan the reply" as ScanReply

  [*] --> Start
  Start --> Shirt: Scan my shirt
  Shirt --> Start: Use this colour
  Start --> Lobby: Host game
  Start --> ScanInvite: Join game
  ScanInvite --> Reply: code scanned
  Reply --> Lobby: the host scans it
  Lobby --> Invite: Add player
  Invite --> ScanReply: Scan reply
  ScanReply --> Lobby: reply scanned
```

Every scan screen has **Cancel**, and a waiting joiner can cancel too. **Done** closes the invite.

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
  Over --> Lobby: Back to lobby
  Lobby --> [*]: Leave game
```

## In a match

| | |
|---|---|
| Aim | Point the rear camera at a shirt. The crosshair locks on, names the player and shows their health. |
| Fire | Tap anywhere. 10 charges; reload with ⟳, or it reloads by itself when empty (1.8 s). |
| Health | 100. A hit takes 25, so 4 hits eliminate. The bar has one segment per hit, with the number beside it. At 25 or less, your screen's edges pulse red. |
| The screen | Visor corners frame the view, and the goal ("First to 5") sits above the scores. A crown marks the leader. The reload button's ring fills as you reload. While eliminated, a ring counts down to your respawn. |
| Hit feedback | A faint ✕ as you fire, then a full ✕ and "−25" when the host confirms the hit. Eliminations within 8 s are called out: Double, Triple, Rampage. |
| Where it came from | When you're hit, a red arc at the edge points roughly toward the shooter. It uses both phones' compasses; on iPhone, allow motion access. |
| Eliminated | Out for 6 s, then back with 2 s of protection. |
| Winning | The first to reach the elimination count wins. |

## Target practice

**Target practice** on the start screen is a 60-second round alone: no shirt colour, no other
phones, no Wi-Fi.
- **The drones:** three glowing drones hover around you over the camera picture.
  - With motion sensors, each drone keeps its place in the room. Turn and tilt the phone to find
    them; an arrow at the edge points to the nearest one.
  - Without sensors (a laptop, or motion access refused on iPhone), they float in front of you.
- **Shooting them:** a drone takes four hits, like a player. The blaster, charges, reload, markers
  and multi-kill callouts are the same as in a match. A destroyed drone is replaced after 0.6 s.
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
