## Context

- **Today:** phones link with WebRTC on one Wi-Fi, with no STUN or TURN. The first link takes two
  QR scans side by side, and the host runs `Game` (D3, D4).
- **The problem:** players can't join from another room, and a phone on mobile data can't join at
  all.
- **The owner's other game:** it hit the same wall. P2P between two machines in one house needed a
  TURN relay, and the free relays are gone. It moved to a server of its own on the owner's VM. That
  server relays room messages unread and serves the game, behind the host stack's Caddy.
- **Same approach here:** Blaster Tag follows that pattern, in its own repository, with no
  reference from either repository to the other.

## Goals / Non-Goals

**Goals:**
- Host, see the open games, join with a 4-digit code or a shared link, from any network.
- Start as soon as two players are in.
- The host's phone keeps running the rules, and host takeover keeps working.
- The game is served by the same server. Practice works offline.

**Non-Goals:** accounts, persistence, a database, rules on the server, a QR fallback, TURN or
WebRTC.

## Decisions

### A WebSocket relay instead of WebRTC

Each phone opens one WebSocket to `/rooms` on the game's own address. The server keeps rooms in
memory: a code, a lobby name, and its members by player id. It forwards each message to one member
or to all, and never reads the payload.

- **Why not WebRTC:** WebRTC across networks needs STUN and TURN, which is the wall the other game
  hit.
- **Latency:** through the relay it is tens of milliseconds. That is well under the 250 ms minimum
  gap between hits.

```mermaid
sequenceDiagram
  participant H as Host phone (Game)
  participant S as Server (relay)
  participant J as Joining phone
  H->>S: open {id, name}
  S-->>H: opened {code: 4821}
  J->>S: GET /api/lobbies
  S-->>J: [{name: "Ana", players: 1, playing: false}]
  J->>S: enter {id, code: 4821}
  S-->>J: entered {members}
  S-->>H: here {id: J}
  J->>S: to host: hello {name, colour}
  S-->>H: from J: hello
  H->>S: to all: state
  S-->>J: from H: state
```

- **Client → server messages:**
  - `open {id, name}` opens a room. The reply is `opened {code}`.
  - `enter {id, code}` joins one. The reply is `entered {code, members}`, or `refused {reason}`
    with reason `code` (no such game), `full` or `busy` (too many tries).
  - `to {to: id | '*', msg}` relays a message.
  - `status {name, players, playing}` comes from the current host and feeds the list.
- **Server → client messages:**
  - `from {from, msg}` carries a relayed message.
  - `here {id}` and `gone {id}` announce members.
  - `opened`, `entered` and `refused` answer the requests above.
- **Members:** the same id entering again replaces the old socket, which is a reconnect. A room is
  removed 60 s after its last member leaves, so a lone host whose connection blips keeps their
  code.

### The room logic stays on the phones

`Room` keeps the host-authoritative protocol: `hello`, `welcome`, `state` (heartbeat 1 s), `hit`,
`shot`, `start`, `lobby`, `moved`. Its transport changes from a map of WebRTC links to one relay.

- **Members:** "linked to a player" becomes "the player is a member of the room right now". The
  server's `here` and `gone` keep that list.
- **Host takeover:**
  - `gone` for the host triggers it at once, through the same `chooseHost`.
  - The 4 s silence rule stays, for a host whose socket lingers while the phone sleeps.
  - Rival hosts settle it as today.
- **Removed:** the mesh, the signal codes and the QR invite flow.

### Codes, the list and limits

- **Codes:** 4 digits, unique among open rooms, easy to type on a phone keypad. A room keeps its
  code for its whole life, through host changes.
- **`GET /api/lobbies`:**
  - the open rooms, newest first, at most 30;
  - each one's name, players and whether a match is playing;
  - never their codes, so anyone can see a game but only someone with the code joins.
- **Limits:**
  - 8 players per room (the game's own limit);
  - 200 rooms;
  - 20 failed `enter` tries per minute per address (a 4-digit code would otherwise be easy to
    guess);
  - 16 KB per message;
  - 60 messages a second per socket.
- **Origins:** the server only accepts browser origins in `ALLOWED_ORIGINS` (its own site), as the
  other game does.

### The link

`https://<site>/?join=4821` opens the game.
- **Ready to play:** if the player has a name and colour, it joins at once.
- **Not ready yet:** it fills the code and joins after **Join**.
- **Sharing:** **Share** uses the phone's share sheet (`navigator.share`). Without one, it copies
  the link.

### One server for the game and its rooms

`server/index.mjs` serves:
- the static game (`public/` in development, `dist/` in production);
- `/api/lobbies`, `/health` and the `/rooms` WebSocket.

**Modes:**
- **Development:** `npm run dev` adds https with the self-signed certificate on the Wi-Fi, as the
  old dev server did, so phones can test.
- **Production:** it speaks plain http behind the host's Caddy.

**Dependencies:** one, `ws`, for WebSockets. The pure room registry (`server/rooms.js`) has unit
tests.

### Hosting

The game moves to `https://blaster-tag.138-2-144-201.sslip.io/`. Its setup mirrors the owner's
other game:
- **The image:** a Dockerfile builds `dist/` and runs the server.
- **The container:** `compose.yml`, with no database.
- **The site:** a Caddy site file.
- **Install:** `install.sh` writes the site and reloads the host's Caddy.
- **Checks:** a smoke test.
- **Deploying:** a `deploy.yml` on published releases builds a multi-arch image on ghcr.io,
  installs it over SSH, waits for `/health`, rolls back if it never answers, and smoke-tests the
  site.
- **Configuration:** host names come from GitHub settings, never from the repository.
- **CI:** `ci.yml` (tests and e2e) replaces `pages.yml` on pushes and pull requests.
- **GitHub Pages:** turned off once the new site is live; the owner doesn't need it. Nothing
  forwards from the old address. A copy installed from it keeps its old offline game until it is
  removed, so the owner installs the game again from the new address.

### Each colour once per game

Two players in the same colour can't be told apart, so a game holds each colour once: the same
preset, or a scanned colour within 20° of hue (the hit tolerance). The 8 presets are 30° or more
apart, so they all fit in one game; the lobby still warns when two look alike (within 35°). The
host's `status` gives the server the hues worn, and the list shows a game where a player's colour
is taken as not joinable. The host's `Game.join` is the rule: it refuses a new player in a worn
colour (`taken`), and a returning player who asks for a worn colour keeps their own.

### Players leaving a match

The server's `gone` reaches the host at once, so the host's `Game` knows how many players are
still connected. A match with fewer than two connected players stops after 10 s, back to the
lobby, and every phone says why. The 10 s let a phone that dropped for a moment come back without
ending the match; meanwhile the remaining player sees the countdown. A match of three or more goes
on when one leaves. A new host restarts the wait, because the old host's clock is gone with it.

### Offline

The service worker still keeps the app, so it opens offline and practice works. Without a
connection to the server, **Host game** and the open games say that matches need internet. The
list is refreshed every 5 s while the Online play screen shows.

## Risks / Trade-offs

- **Matches need internet:** accepted by the owner. Practice stays offline.
- **A server to run:** the same VM and pattern as the other game. Lobbies are in memory, so a
  restart closes them, and phones reconnect into a fresh room only if they still have its host.
  - **Accepted:** a deploy ends running games, so deploy when nobody plays.
- **Public lobby names:** player names are visible to anyone who opens the game. The code still
  guards joining.
- **Mobile data latency:** usually 30–80 ms. Hits are claimed by the shooter (D3), so lag never
  costs a hit that was seen.

## Migration Plan

1. Build and test locally: server units, and an e2e with three phones through a local server.
2. Merge. The owner adds the deploy key and GitHub settings once, as for the other game.
3. Publish release v0.3.0. Deploy, then smoke-test the site.
4. Turn GitHub Pages off and delete its environment.
5. **Rollback:** an older release can be redeployed by hand.
