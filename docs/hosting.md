# Hosting and releases

The game and its server run as one container on the owner's VM, behind the HTTPS proxy (Caddy) of
another stack already on that VM, called **the host stack** here (D7). The server keeps everything
in memory: there is no database and nothing to back up.

```mermaid
flowchart LR
  phone["Phones"] -- "https://SERVER_ADDRESS<br/>(game, /api/lobbies, /rooms)" --> caddy
  subgraph vm["The VM"]
    caddy["The host stack's Caddy<br/>imports sites/blaster-tag.caddy"]
    game["blaster-tag container<br/>Node server :8080"]
    caddy -- "the host stack's network" --> game
  end
```

## Releasing

1. Merge the work to `main`; CI must pass on it (`ci.yml`: tests, e2e, the image built and
   smoke-tested).
2. Set the version in `package.json` (`X.Y.Z`) in that work.
3. Publish a GitHub Release with the tag `vX.Y.Z` on `main` (not a pre-release).

`deploy.yml` then:
1. waits for CI on that commit, and stops if it failed;
2. builds the image for arm64 and amd64 and pushes it to `ghcr.io/<owner>/blaster-tag`;
3. writes `.env` on the VM from the GitHub settings and runs `deploy/install.sh` there, which
   starts the container and adds the site to Caddy (a reload, so the host stack's own sites keep
   serving);
4. waits up to 3 minutes for `/health`, and rolls back to the previous version if it never
   answers;
5. runs `deploy/smoke-test.mjs` (the game, its files, the lists, and a room with a code), then
   removes images older than the previous version.

A release can be deployed again by hand: **Actions → Deploy → Run workflow** with its tag. A
restart ends the rooms in play; the phones reconnect and their host opens the room again.

## One-time setup

GitHub settings of this repository, environment **production** (variables and secrets):

| Setting | Kind | Value |
|---|---|---|
| `SERVER_ADDRESS` | repository variable | the site's name, e.g. `blaster-tag.<ip with dashes>.sslip.io` |
| `HOST_DIR` | variable | the host stack's directory on the VM (its Caddy imports `sites/*.caddy` from there) |
| `HOST_PROJECT` | variable | the host stack's compose project: its Caddy container is `<project>-web-1`, its network `<project>_default` |
| `DEPLOY_HOST` | secret | the VM's address |
| `DEPLOY_USER` | secret | the SSH user (in the `docker` group) |
| `DEPLOY_SSH_KEY` | secret | a private key for that user, made for this repository only |
| `DEPLOY_KNOWN_HOSTS` | secret | the VM's host key line (`ssh-keyscan <address>`), pinned |

The VM pulls the image from ghcr.io with the workflow's own token, so the image can stay private.

## The old address

Until 0.3.0 the game was on GitHub Pages. After the first release is live, run **Actions →
Forward the old address** once: it replaces the Pages copy with `forwarder/`, a page that forwards
to `SERVER_ADDRESS` (keeping a `?join=` code) and a service worker that empties the old offline
copy and moves open pages over. Phones that installed the old address should install the game again
from the new one.

## Checking a server

```bash
node deploy/smoke-test.mjs https://SERVER_ADDRESS
```

On the VM: `docker compose -f ~/blaster-tag/compose.yml logs -f blaster-tag`.

## Settings of the server

| Variable | Default | |
|---|---|---|
| `PORT` | 8080 (8443 with `--dev`) | |
| `HOST` | `0.0.0.0` | |
| `CLIENT_DIR` | `dist/` (`public/` with `--dev`) | the game's files |
| `ALLOWED_ORIGINS` | any | comma-separated origins that may open `/rooms` from a browser |
| `TRUST_PROXY` | off | `1` behind Caddy: the wrong-code limit uses `X-Forwarded-For` |
