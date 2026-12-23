# Deploying bluechip

A deployment is two images built from this repository, plus the services the server needs:

```
browser ─▶ TLS proxy ─┬─▶ paper.bluechip.markets ─────▶ web (Caddy, :80): static pages
Telegram ─▶           └─▶ paper-api.bluechip.markets ─▶ server (Node, :8080) ─┬─▶ PgBouncer ─▶ Postgres + pgvector
                                                                              ├─▶ Postgres (bluechip_engine)
                                                                              ├─▶ Valkey
                                                                              └─▶ S3-compatible bucket
```

- **web** (`apps/web/Dockerfile`): the static build behind Caddy. `VITE_*` settings are **build args**.
- **uikit** (`apps/uikit/Dockerfile`): the component kit, static behind Caddy, with no settings. It shows example data
  and talks to no server; search engines are kept off it.
- **server** (`apps/server/Dockerfile`): the API, background work and the Telegram bot. It runs pending migrations,
  then starts. Its settings are **runtime environment variables**.
- **Postgres 18 with pgvector**, holding two databases: `bluechip` and `bluechip_engine` (the durable engine's).
- **PgBouncer** (transaction mode) and **Valkey** (no persistence), both in `deploy/compose.yaml`.
- **A bucket** (Cloudflare R2, or any S3-compatible store) for exports and archived history.

Paper money (Base Sepolia) and production (Base) are separate deployments with their own database, bot and keys.
Every setting is in [`.env.example`](./.env.example); keep each deployment's copy as
`deploy/.env.paper` or `deploy/.env.production` (git-ignored).

This guide deploys to a VPS with Dokploy. For managed clouds: [Google Cloud](./gcp.md), [AWS](./aws.md).

## 1. Before you start

- A VPS with 4 GB of memory or more (the web build needs it) and Docker; [Dokploy](https://dokploy.com) installed.
- DNS `A` records to the VPS: `paper.bluechip.markets` and `paper-api.bluechip.markets` (production: `bluechip.markets`
  and `api.bluechip.markets`).
- The contracts are deployed and verified: paper's on Base Sepolia (`packages/chain/src/deployments/Sepolia.ts`),
  production's v0 on Base (`contracts/deployments/8453.json`). They come from a workstation:
  `node scripts/bin.ts contracts deploy --network <sepolia|base> --broadcast`, then `contracts record` and
  `contracts verify`.

## 2. Postgres

In the Dokploy project: Create Service → Database → PostgreSQL, image `pgvector/pgvector:0.8.1-pg18-trixie` (mount its
volume at `/var/lib/postgresql`), database `bluechip` and user `bluechip`: PgBouncer logs in as that user and looks up
every other user's password through it. Nothing else: the server's migrations make the rest.

Or use the bundled one: `COMPOSE_PROFILES=postgres` and `POSTGRES_PASSWORD` in the environment.

## 3. The compose service

Create Service → Compose, type **Docker Compose**, the repository's branch, compose path `./deploy/compose.yaml`.
Paste `deploy/.env.paper` into its Environment tab, leaving out `BASESCAN_API_KEY`. With Dokploy's Postgres, set
`PGBOUNCER_DB_HOST` to its internal host and keep **Isolated Deployment** off, so the server reaches it on
`dokploy-network`.

The databases' URLs have no defaults:

- `DATABASE_URL`: the server's own user (`bluechip_server`) through PgBouncer at
  `bluechip-pgbouncer:6432`, never `pgbouncer:6432`. Every project's services share `dokploy-network`, where
  `pgbouncer` (and `server`) may answer from another deployment; `bluechip-pgbouncer` is an alias on this project's
  own network only.
- `MIGRATION_DATABASE_URL`: the tables' owner (`bluechip`). In production the server refuses to start when
  `DATABASE_URL` is the owner too, since the owner may rewrite the append-only logs.
- `NETWORK` (`sepolia` or `base`): required in production, where the server refuses to start without it, or when
  `BASE_RPC_URL`'s node is on another chain.

Domains tab, HTTPS with Let's Encrypt:

- service **web**, `paper.bluechip.markets`, port **80**;
- service **server**, `paper-api.bluechip.markets`, port **8080**;
- service **uikit**, the kit's own domain (for example `kit.bluechip.markets`), port **80**. It is the same in every
  deployment, so one domain for it is enough.

Deploy, then open `https://paper-api.bluechip.markets/api/version` and the site.

## 4. After the first deploy

Every start runs `src/bin/migrate.ts` before the server, as the owner (`MIGRATION_DATABASE_URL`): the migrations (the
extension, the role `bluechip_app` that may only add to the logs, the schema, the logs' partitions and grants), then the
engine's database named in `ENGINE_DATABASE_URL` if it's missing, and the server's own user named in `DATABASE_URL`
(`bluechip_server`) with that URL's password, as a member of `bluechip_app`. Changing that password in `DATABASE_URL`
and redeploying rotates it. No psql needed.

Admins are added on the server's host: `node apps/server/src/bin/admin.ts add <name> admin`, then `invite <id>` prints a
one-time link where they enroll a passkey of their own.

## 5. Running it

- **Telegram**: the server registers its webhook (`API_ORIGIN/telegram/webhook`) at start. One bot per deployment.
- **Releases**: redeploy; each image reads the commit it's built from (only `.git`'s HEAD and refs reach the build),
  and `/health` and `/api/version` report it. Set `APP_VERSION` only to override it. Migrations run
  on every start; one that fails stops the container, so old code never serves a new schema.
- **Backups**: the database's Backups tab to an S3 destination, daily. Keep `AGENT_KEY_ENCRYPTION_KEY`, the VAPID keys
  and the operator key outside the VPS: a restore is useless without the first.
- **Logs** are JSON on stdout (the Logs tab), and go to Axiom with `AXIOM_*` set.
- **Scaling**: one or two copies of `ROLE=all` to start. Later, split the server into a service per role (`api`,
  `trading`, `automations`, `assistant`, `notify`, `control`; `apps/server/src/roles/`), all on the same databases.
  Only `api` takes the domain. Each copy registers its container's own address with the engine (leave `RUNNER_HOST`
  unset; set it only where a container's first address isn't one the other copies reach). Telegram's webhook is
  registered by whichever copy hosts the singletons (`control`, or `all`).
- **Client addresses**: rate limits and the audit log read the client's address from `X-Forwarded-For`, the entry
  written by the nearest trusted proxy: `TRUSTED_PROXY_HOPS` is how many proxies in front of the server append to
  it, 1 by default (Traefik, which drops what an untrusted client sent). Behind Cloudflare's proxy and Traefik, set
  2 and trust Cloudflare's addresses in Traefik's `forwardedHeaders`; with no proxy, 0 (the socket's address).
- **Request sizes**: the server refuses a body over 256 KiB (`413`), except the web app's telemetry batches (1 MiB,
  4 MiB unzipped). `/api/openapi.json` and `/api/docs` are served only outside production.

## 6. Production (Base)

Production is a second Dokploy project deploying the same `./deploy/compose.yaml`, with its own database, bucket, bot
and keys:

1. A Postgres of its own (step 2), and an R2 bucket (`STORAGE_*`).
2. A Compose service from `./deploy/compose.yaml`, its Environment tab `deploy/.env.production` (`NETWORK=base`,
   `VITE_NETWORK=base`, `VITE_API_URL=https://api.bluechip.markets`, `PUBLIC_ORIGIN=https://bluechip.markets`,
   `RP_ID=bluechip.markets`, `DEPLOYMENT_ENVIRONMENT=production`), with the databases' URLs and `PGBOUNCER_DB_HOST` filled
   in. No `OPERATOR_PRIVATE_KEY`: production has no faucet or paper feeds. Leave `ZEROEX_API_KEY` empty (0x is off).
   `ENS_NETWORK=mainnet` and `NAMESPACE_API_KEY` (bchip.eth's key on mainnet; paper's is `sepolia` and its key).
3. Domains: service **web** on `bluechip.markets`, port 80; service **server** on `api.bluechip.markets`, port 8080.
   Remove the domain from any earlier landing-only service first.
4. Deploy, then check `https://api.bluechip.markets/api/version` and the site. The server registers
   `bluechip_markets_bot`'s webhook at `API_ORIGIN/telegram/webhook` on start.
5. From a workstation: `node scripts/bin.ts posthog apply` and `node scripts/bin.ts axiom apply` (both read
   `deploy/.env.production`), and add an admin on the server's host (step 4).

## Trying the images locally

```sh
docker build -f apps/server/Dockerfile -t bluechip-server .
docker build -f apps/web/Dockerfile --build-arg VITE_NETWORK=local \
  --build-arg VITE_API_URL=http://localhost:8082 -t bluechip-web .
docker run --rm -p 8081:80 bluechip-web
```

Run the server on `-p 8082:8080` with a throwaway environment (`NETWORK=local`, a database of its own,
`PUBLIC_ORIGIN=http://localhost:8081`, `RP_ID=localhost`). Never test with paper's or production's secrets.
