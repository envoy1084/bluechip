# syntax=docker/dockerfile:1.18
# bluechip's component kit: the static build of apps/uikit served by Caddy (apps/uikit/Caddyfile). It shows only
# @bluechip/ui's components with example data, and talks to no server. From the repository root:
#
#   docker build -f apps/uikit/Dockerfile -t bluechip-uikit .
#
# It serves on port 80.

ARG NODE_IMAGE=node:26.15.1-alpine3.24@sha256:dd6f241b9c59c6b93629e3b597f4581a834bce342b9834a68cd6cb264abe113f
ARG CADDY_IMAGE=caddy:2.11.9-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0

FROM ${NODE_IMAGE} AS pnpm
# The version in package.json's packageManager (Node 26 ships no Corepack).
RUN npm install --global --no-fund --no-audit --no-update-notifier pnpm@12.21.0
WORKDIR /app

# Every package of the lockfile, downloaded into a store: this layer depends on the lockfile alone.
FROM pnpm AS fetch
COPY pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches patches
RUN pnpm fetch --store-dir /pnpm/store --cache-dir /pnpm/cache

# The kit and the workspace packages it builds from. Every manifest is copied so pnpm sees the workspace the lockfile
# describes (a new workspace member adds its line here).
FROM pnpm AS install
COPY pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches patches
COPY package.json ./
COPY apps/e2e/package.json apps/e2e/
COPY apps/server/package.json apps/server/
COPY apps/uikit/package.json apps/uikit/
COPY apps/web/package.json apps/web/
COPY packages/chain/package.json packages/chain/
COPY packages/devnet/package.json packages/devnet/
COPY packages/domain/package.json packages/domain/
COPY packages/ui/package.json packages/ui/
COPY scripts/package.json scripts/
RUN --mount=type=bind,from=fetch,source=/pnpm,target=/pnpm,rw \
  pnpm install --offline --frozen-lockfile --ignore-scripts \
  --store-dir /pnpm/store --cache-dir /pnpm/cache --package-import-method copy \
  --filter "@bluechip/uikit..." --filter "!@bluechip/devnet"

FROM install AS build
RUN apk add --no-cache brotli
# Tailwind finds its classes in every file .gitignore doesn't exclude.
COPY .gitignore ./
COPY packages/domain/src packages/domain/src
COPY packages/ui/src packages/ui/src
COPY apps/uikit apps/uikit
ENV NODE_ENV=production
WORKDIR /app/apps/uikit
# Vite directly: `pnpm run` checks the whole workspace's install, and this one is filtered.
RUN node_modules/.bin/vite build
# Compressed once here, so Caddy serves text files without compressing them on every request.
RUN find dist -type f -size +1k \( -name '*.js' -o -name '*.css' -o -name '*.html' -o -name '*.svg' -o -name '*.json' \) \
  -exec gzip -9 -k {} + -exec brotli --best --keep {} +

FROM ${CADDY_IMAGE} AS runtime
# Caddy keeps its state in /data and /config; the binary may bind port 80 without root (cap_net_bind_service).
RUN addgroup -S caddy && adduser -S -D -H -G caddy caddy && chown -R caddy:caddy /data /config
COPY apps/uikit/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/apps/uikit/dist /srv

USER caddy
EXPOSE 80
HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 \
  CMD wget --quiet --spider http://127.0.0.1/healthz || exit 1
