# syntax=docker/dockerfile:1
# The game's server with the game itself (design: online-lobbies, docs/hosting.md): one container
# serves the game, its open games and its rooms at one address. Build from the repository root:
#   docker buildx build -f deploy/Dockerfile --platform linux/arm64,linux/amd64 --build-arg VERSION=v0.3.0 .
# Everything is plain JavaScript, so arm64 builds on an amd64 runner without CPU emulation.

# The game: public/ with the release's version in the service worker.
FROM --platform=$BUILDPLATFORM node:24-alpine AS game
WORKDIR /src
COPY package.json ./
COPY scripts/build.mjs ./scripts/
COPY public ./public
ARG VERSION=dev
RUN VERSION="$VERSION" node scripts/build.mjs

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8080 HOST=0.0.0.0 CLIENT_DIR=/app/dist
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY server ./server
COPY --from=game /src/dist ./dist
EXPOSE 8080
USER node
HEALTHCHECK --interval=10s --timeout=5s --start-period=10s --retries=6 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:8080/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "server/index.mjs"]
