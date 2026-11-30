# Deploying bluechip on Dokploy

bluechip runs as two images per deployment, built from this repository by Dokploy on the VPS, beside the services the
server needs (PgBouncer, Valkey, Postgres and an object store):

```
browser ───────────▶ Traefik (Dokploy, TLS) ─┬─▶ bluechip.markets ─────▶ web (Caddy, :80): static pages
browser, Telegram ─▶                         └─▶ api.bluechip.markets ─▶ server (Node, :8080)
                                                                          ├─▶ PgBouncer ─▶ Postgres + pgvector
                                                                          ├─▶ Postgres (the engine's database)
                                                                          ├─▶ Valkey
                                                                          └─▶ object storage (S3, R2)
```

- **web** (`apps/web/Dockerfile`, `apps/web/Caddyfile`): the static build (prerendered `/` and `/legal/*`, the SPA
  shell `/_shell.html` for every other path) served by Caddy. It proxies nothing: the browser calls the server on its
  own domain (`VITE_API_URL`). `VITE_*` settings are written into the bundle, so they are **build args**.
- **server** (`apps/server/Dockerfile`): the API, the durable engine (crons, workflows) and the Telegram bot, on its
  own domain. It applies pending migrations, then starts. It answers CORS for the web app's origin (`PUBLIC_ORIGIN`)
  only, with credentials, and refuses writes from any other origin. Its settings are **runtime environment
  variables**.
- **postgres**: Postgres 18 with **pgvector** (the assistant's recall and the help center's search). Either Dokploy's
  managed database with the pgvector image, or the `postgres` service of `deploy/compose.yaml`.
- **pgbouncer** and **valkey**: services of `deploy/compose.yaml` ([Postgres](#2-postgres-with-pgvector)). The server
  reaches the app's database through PgBouncer in transaction mode, so nothing in it relies on session state.
- **Object storage**: an S3-compatible bucket (Cloudflare R2), for the exports people ask for and the logs' archived
  months.

Paper money (`paper.bluechip.markets` and `paper-api.bluechip.markets`, Base Sepolia) and production
(`bluechip.markets` and `api.bluechip.markets`, Base) are two Dokploy projects deploying the same
`deploy/compose.yaml` with their own environment, database, Telegram bot and keys. Until mainnet, `bluechip.markets`
is the landing alone ([below](#10-the-landing-until-mainnet)), sending people to paper money. The web and its API are subdomains
of one site, so the server's host-only session cookie (`SameSite=Lax`, `Secure`, `HttpOnly`) goes with the page's
requests.

## 1. Before you start

- DNS: `A` records for `paper.bluechip.markets`, `paper-api.bluechip.markets`, `bluechip.markets` and
  `api.bluechip.markets` to the VPS.
- The VPS builds the images: give it about 4 GB of memory for the web build (Vite), and room for Docker's build cache.
- Contracts are deployed from a workstation, never from these images (`node scripts/bin.ts contracts deploy
  --network sepolia`).

## 2. Postgres with pgvector

Each deployment has its own database. The `vector` extension is created by the migrations, so the database user
must be allowed to create it (the image's `POSTGRES_USER` is a superuser).

**Option A, Dokploy's managed Postgres** (recommended: Dokploy's scheduled backups work on it). In the project,
Create Service → Database → PostgreSQL, and set its Docker image to
`pgvector/pgvector:0.8.1-pg18-trixie` (Dokploy's default `postgres` image has no pgvector, and the migrations fail on
`CREATE EXTENSION vector`). Postgres 18 images keep their data in `/var/lib/postgresql`; if Dokploy mounts the
volume at `/var/lib/postgresql/data` and the container refuses to start, change the mount path to
`/var/lib/postgresql`. Deploy it, then use its **internal** connection URL as the server's `DATABASE_URL`. The server joins `dokploy-network`
(declared in `deploy/compose.yaml`) to reach it; keep the compose service's **Isolated Deployment** off.

**Option B, the bundled service.** Set `COMPOSE_PROFILES=postgres` and `POSTGRES_PASSWORD` in the compose
service's environment. Its data lives in the compose project's `postgres` volume.

Either way, make the durable engine's database beside the app's, once: `CREATE DATABASE bluechip_engine OWNER
bluechip;` (its `cluster_*` tables are created by the engine itself at start). The server reaches the app's database
through the compose file's PgBouncer (`DATABASE_URL`, `pgbouncer:6432` by default; set `PGBOUNCER_DB_HOST` to the
managed database's internal host) and the engine's directly (`ENGINE_DATABASE_URL`, `postgres:5432` by default).

**The server's user.** The migrations make a role, `bluechip_app`, that may read and write every table but only add to
the logs (`events`, `audit_log`, `usage_events`: no update, delete or truncate), and makes and drops the logs' months
only through two functions that run as the owner (a month is dropped only past its retention). After the first
migration, make the server a user of that role, once:

```sql
CREATE USER bluechip_server PASSWORD '…' IN ROLE bluechip_app;
```

Then `DATABASE_URL` is `bluechip_server`'s (through PgBouncer), and `MIGRATION_DATABASE_URL` the owner's, which only
the migrations use. Until it's set, the server runs as the owner and the logs rely on their triggers alone.

**PgBouncer** (the compose file's `pgbouncer`, `POOL_MODE=transaction`) fronts the app's database; the durable
engine keeps its own connections straight to Postgres. **Valkey** (the compose file's `valkey`, `VALKEY_URL`) holds
rate limits, prices, idempotent replies, the switches' cache and live events, with no persistence: it rebuilds itself.
**Object storage** is an S3-compatible bucket (Cloudflare R2), set by `STORAGE_*`, for exports and archived history.

## 3. The compose service

In a Dokploy project (`bluechip-paper`, then `bluechip`): Create Service → Compose.

- Compose type: **Docker Compose** (not Stack: Stack mode doesn't build images).
- Provider: the GitHub repository, branch `main`, compose path `./deploy/compose.yaml`.
- Auto deploy on push, if wanted.

Dokploy writes the Environment tab to `deploy/.env`, which the server reads (`env_file`) and the web build's args
interpolate.

## 4. Environment

Every name, its meaning and its local default is in `apps/server/.env.example` and `apps/web/.env.example`. Never
reuse a value between paper and production.

Each deployment's settings are one git-ignored file here, server runtime variables and web build args together, in
the format the Environment tab takes: `deploy/.env.paper`, `deploy/.env.production` and `deploy/.env.landing`. Paste
it into the tab after checking every line marked `CHANGE` (`DATABASE_URL` is a placeholder for the database's
internal URL). The apps keep only `.env.local` and `.env.example`; the same files serve the workstation:

- `pnpm --filter @bluechip/web build --mode paper` (or `production`, `vite build`'s default) reads
  `deploy/.env.<mode>` (`envDir` in `apps/web/vite.config.ts`; Vite exposes only `VITE_*`).
- `node scripts/bin.ts contracts deploy --network sepolia` reads `deploy/.env.paper` (`BASE_RPC_URL`,
  `OPERATOR_PRIVATE_KEY`, Alpaca's keys, and `BASESCAN_API_KEY`, which is for this command only: leave it out of
  the tab). `axiom apply` reads `deploy/.env.production` and `posthog apply --project <p>` `deploy/.env.<p>`.
- A local server on paper's settings needs a database of its own, passed ahead of the file (which never overrides a
  set variable), and must not take over the paper bot's updates, so leave the `TELEGRAM_*` lines out:
  `DATABASE_URL=postgres://… node --env-file=<(grep -v '^TELEGRAM_' deploy/.env.paper) apps/server/src/bin/migrate.ts`,
  then `src/main.ts` the same way.

**Web build args** (public: they ship in every page; `APP_VERSION` is the server's build arg too, see
[Operations](#8-operations)):

| Name                           | Paper                                | Production                     |
| ------------------------------ | ------------------------------------ | ------------------------------ |
| `VITE_NETWORK`                 | `sepolia`                            | `base`                         |
| `VITE_API_URL`                 | `https://paper-api.bluechip.markets` | `https://api.bluechip.markets` |
| `VITE_POSTHOG_PROJECT_API_KEY` | paper's project key                  | its own                        |
| `VITE_POSTHOG_HOST`            | `https://t.envoy1084.xyz`            | the same                       |
| `VITE_SITE_URL`                | unset (network's site)               | unset                          |
| `VITE_DEPLOYMENT_ENVIRONMENT`  | unset (`paper`)                      | unset                          |
| `VITE_APP_URL`                 | unset                                | unset (the landing's only)     |
| `APP_VERSION`                  | the commit deployed (short SHA)      | the same                       |

The browser calls the server at `VITE_API_URL` (the API, its live stream, `/api/rpc` and the telemetry relay
`/api/sync/*`) and sends analytics straight to `VITE_POSTHOG_HOST` (PostHog's reverse proxy); the image's CSP allows
both in `connect-src`, and PostHog in `script-src`. Every network but `base` is `noindex` (its `robots.txt`, and Caddy's `X-Robots-Tag`); only production writes
`sitemap.xml`.

**Server** (`NODE_ENV=production` and `PORT=8080` are set by the compose file):

- Origins and passkeys: `PUBLIC_ORIGIN`, the web app's origin (`https://paper.bluechip.markets`: the passkeys'
  origin, links in messages, the only origin CORS allows), `RP_ID`, the web app's domain (`paper.bluechip.markets`;
  passkeys are bound to it for good: choose it once). The server's own origin, `API_ORIGIN`, is set by the compose
  file from `VITE_API_URL`.
- Database and keys: `POSTGRES_PASSWORD` (or `DATABASE_URL` and `ENGINE_DATABASE_URL` for a database elsewhere),
  `AGENT_KEY_ENCRYPTION_KEY` (`openssl rand -base64 32`; losing or changing it makes every agent's key unreadable, so
  keep a copy outside the VPS), `AUDIT_IP_SALT` (`openssl rand -base64 16`: salts the audit log's hashes of clients'
  addresses).
- Stores: `VALKEY_URL` (the compose file's `valkey`), `STORAGE_ENDPOINT` (`https://<account>.r2.cloudflarestorage.com`),
  `STORAGE_BUCKET`, `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY` (`STORAGE_REGION` is `auto`).
- Roles: `ROLE` is `all` until the deployment splits ([Roles](#roles-and-splitting)). `RUNNER_HOST` and `RUNNER_PORT`
  (34431) are how runners reach each other; the compose file sets them.
- Chain: `NETWORK` (`sepolia` or `base`, matching `VITE_NETWORK`), `BASE_RPC_URL`, `BUNDLER`, `BUNDLER_URL`,
  `GAS_SPONSORSHIP`, `ALCHEMY_API_KEY`, `ALCHEMY_GAS_POLICY_ID`; paper also `OPERATOR_PRIVATE_KEY`. The chain watch:
  `BASE_WS_URL` (Alchemy's `wss://` endpoint for the network), and optionally `CONFIRMATIONS` (2) and `CHUNK_SIZE`
  (5000). The route planner: `ZEROEX_API_KEY` on production for 0x's quotes (Kyber needs no key).
- Market data and models: `ALPACA_API_KEY_ID`, `ALPACA_API_SECRET_KEY` (one live stream per Alpaca account: a key
  pair per deployment; `ALPACA_FEED` is `iex` unless set to `sip`), `ANTHROPIC_API_KEY`, `ASSISTANT_MODEL`, `ASSISTANT_SMALL_MODEL`,
  `VOYAGE_API_KEY`, `EMBEDDING_MODEL`.
- Web push: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` (`node scripts/bin.ts vapid`), `VAPID_SUBJECT`.
- Telegram: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_WEBHOOK_SECRET` (`openssl rand -hex 32`); see
  below. In production updates arrive by webhook, elsewhere by polling (`TELEGRAM_UPDATES` overrides it).
- Telemetry and analytics: `DEPLOYMENT_ENVIRONMENT` (`paper` or `production`), `AXIOM_TOKEN`, `AXIOM_DOMAIN`,
  `AXIOM_EDGE_DOMAIN`, `AXIOM_TRACES_DATASET`, `AXIOM_LOGS_DATASET`, `AXIOM_METRICS_DATASET`, `TRACE_SAMPLE_READS`,
  and the server's PostHog settings listed in `apps/server/.env.example`.
- Gas and sending: `SPONSORED_GAS_USD_DAY` (everyone's sponsored dollars a day; each user's month is their plan's),
  `CIRCLE_PAYMASTER` (USDC gas through Circle's paymaster, Base only), `SEND_RATE`, `SEND_SLOT_WAIT`; keep the Gas Manager policy's own daily and per-sender caps set in Alchemy's dashboard as the
  backstop.
- Admins: `ADMIN_SESSION_MINUTES` (an admin's session, 30). Admins are never added through the API; on the
  server's host, `node apps/server/src/bin/admin.ts add <name> <admin|support>` prints an id, `invite <id>` prints a
  one-time link (24 hours) to `PUBLIC_ORIGIN/admin/enroll` where they enroll a passkey of their own and then sign in
  at `/admin/signin`, `remove <id>` ends their sessions, and `session <id>` opens a session and prints its cookie
  (`bluechip_admin`) for emergencies.
- Automations and channels: `AUTOMATION_JITTER_SECONDS` (120), `TELEGRAM_SEND_RATE` (25); the planner's
  `AGGREGATORS_ENABLED` (on).
- Schedules: `RECONCILE_ENABLED`, `SCHEDULES_ENABLED`, `CHAIN_WATCH_ENABLED` (all on by default).

**Compose** (only with the bundled Postgres): `COMPOSE_PROFILES=postgres`, `POSTGRES_PASSWORD`, and optionally
`POSTGRES_USER`, `POSTGRES_DB`.

## 5. Domains

Domains tab → Add domain, twice, HTTPS on with Let's Encrypt, path `/`:

- service **web**, host `paper.bluechip.markets` (production: `bluechip.markets`), container port **80**. Caddy
  sends HSTS (one year) and the security headers itself, so Traefik needs no middleware.
- service **server**, host `paper-api.bluechip.markets` (production: `api.bluechip.markets`), container port
  **8080**.

Dokploy adds Traefik's labels and network to both. Deploy, then check `https://paper-api.bluechip.markets/api/version`
(the server's network) and the landing page.

## 6. Telegram

With `NODE_ENV=production` the bot takes updates by webhook. At startup the server registers
`API_ORIGIN/telegram/webhook` (`https://paper-api.bluechip.markets/telegram/webhook`, or `TELEGRAM_WEBHOOK_URL`) with
`TELEGRAM_WEBHOOK_SECRET` itself; Telegram posts to the server's domain. Use a separate bot per deployment (a bot has one webhook). To check it:
`curl https://api.telegram.org/bot<token>/getWebhookInfo`.

## 7. Backups

- Option A: the database's Backups tab, with an S3 destination (Dokploy → Settings → S3 Destinations), daily.
- Option B: a Dokploy schedule on the compose service running
  `pg_dump -U bluechip -d bluechip -Fc > /var/lib/postgresql/backup.dump` in the `postgres` container, then copied
  off the VPS, or Dokploy's volume backups of the `postgres` volume.
- Keep `AGENT_KEY_ENCRYPTION_KEY`, the VAPID keys and the operator key outside the VPS too: a database restore is
  useless without the first.

Restore into an empty database; the server migrates it forward on start.

## 8. Operations

- **Migrations** run on every start, before the server listens (`node src/bin/migrate.ts && exec node src/main.ts`).
  A failed migration stops the container, so the previous schema is never served by new code. To run them alone:
  the server container's terminal in Dokploy, or on the VPS
  `docker compose -p <project> -f deploy/compose.yaml run --rm --no-deps server node src/bin/migrate.ts`.
- **Runners.** The durable engine runs on networked runners that share its database (`ENGINE_DATABASE_URL`): one or
  two copies of `server` as `ROLE=all` is the starting deployment, each reaching the others at its `RUNNER_HOST`.
  Migrations take no lock, so keep Compose mode, which stops the old container before starting the new one, and never
  start two migrating at once.
- **Deploys** rebuild both images. While the server restarts, API requests fail (Traefik answers 502) and the app
  retries; live streams reconnect on their own.
- **Logs** are JSON on stdout (Dokploy's Logs tab); traces, logs and metrics also go to Axiom when configured.
- **Release**: `/health`, `/api/version` and the web app's analytics and telemetry report `APP_VERSION`, a build
  arg of both images that `deploy/compose.yaml` takes from the environment. Set it in the project's Environment to
  the commit you deploy (its short SHA, `git rev-parse --short HEAD`) and redeploy; Dokploy writes it to `.env`, and
  Compose passes it to both builds. Unset, both report `0.0.0`. Locally nothing changes: pnpm's
  `npm_package_version` is used.

## 9. Roles and splitting

One image runs as any role (`ROLE`, `apps/server/src/config/Role.ts`; `src/roles/`):

| `ROLE`        | Runs                                                                   |
| ------------- | ---------------------------------------------------------------------- |
| `all`         | Everything in one process: the API and every shard group (the default) |
| `api`         | The HTTP API; it hosts no entities and calls the others'               |
| `trading`     | The account desks, which decide, sign and send intents                 |
| `automations` | Automation runs and the portfolio triggers                             |
| `assistant`   | The assistant's chat answers and the help center's knowledge refresh   |
| `notify`      | Notification drafts and their delivery                                 |
| `control`     | The crons, the chain watch and the other singletons                    |

Only `api` and `all` serve the API; every other role answers health checks alone.

Splitting is deployment configuration, not code: replace the `server` service with one service per role, each with its
`ROLE`, its replica count and its own `RUNNER_HOST`, all on the same databases (the commented `server-*` services in
`deploy/compose.yaml` sketch it: `api` behind the API's domain with three or more copies, `trading`, `automations` and
`assistant` with two or more, `notify` with one or more, `control` with two, one active per singleton). Only
`api` takes the API's domain. Split when measurements say, not before.

## 10. The landing until mainnet

Until production opens, `bluechip.markets` serves the landing, `/help/*` and `/legal/*` alone, and sends people to
paper money. It is a third deployment: a Compose service with compose path `./deploy/landing.yaml` (the web image
only, no server, no database), domain `bluechip.markets` on port 80. Its build args:

| Name                           | Value                              |
| ------------------------------ | ---------------------------------- |
| `VITE_NETWORK`                 | `base` (indexed, production's SEO) |
| `VITE_APP_URL`                 | `https://paper.bluechip.markets`   |
| `VITE_SITE_URL`                | `https://bluechip.markets`         |
| `VITE_POSTHOG_PROJECT_API_KEY` | **paper's** project key            |
| `VITE_POSTHOG_HOST`            | `https://t.envoy1084.xyz`          |
| `VITE_DEPLOYMENT_ENVIRONMENT`  | unset (`paper`, from the app URL)  |
| `VITE_API_URL`                 | unset: there is no API             |
| `APP_VERSION`                  | the commit deployed                |

`VITE_APP_URL` is an origin, without a trailing slash. With it the build is the landing alone:

- Get started, Sign in, the recover link and the help center's Open bluechip link to the app's site
  (`appHref`, `apps/web/src/lib/appUrl.ts`), and the landing never asks the API who is signed in.
- Every path of the app (`/home`, `/agents/*`, `/welcome`, `/recover`, `/signin`, `/dev/*`, anything without a page
  of its own) is a `302` to the same path and query on the app's site, from Caddy (`APP_URL`), before the shell
  loads; the shell does the same if it ever runs there.
- A `paper.` app is named in `llms.txt` as the open beta on paper money.
- Analytics report as paper money (`environment: paper`, `network: sepolia`) into paper's PostHog project, so the
  funnel from the landing into the app is one project's; posthog-js keeps its ids in a cookie on `bluechip.markets`
  shared with its subdomains, so the anonymous id carries into `paper.bluechip.markets`. The browser's telemetry
  (Axiom, through the server) is off.
- `robots.txt`, `sitemap.xml`, canonical URLs and social images are production's; the manifest opens the landing in
  the browser (the app to install is paper money's).

**At mainnet:** remove this deployment, attach `bluechip.markets` and `api.bluechip.markets` to production's
`deploy/compose.yaml` (no `VITE_APP_URL`, production's own PostHog key), and redeploy.

## Trying the images locally

```sh
docker build -f apps/server/Dockerfile -t bluechip-server .
docker build -f apps/web/Dockerfile --build-arg VITE_NETWORK=local \
  --build-arg VITE_API_URL=http://localhost:8082 -t bluechip-web .
docker run --rm -p 8081:80 bluechip-web
```

The landing alone: `docker build -f apps/web/Dockerfile --build-arg VITE_NETWORK=base --build-arg
VITE_APP_URL=https://paper.bluechip.markets -t bluechip-landing .`, then `curl -I localhost:8081/home` answers `302`
to `https://paper.bluechip.markets/home`.

Run the server on `-p 8082:8080` with a throwaway environment (`NETWORK=local`, a database of its own,
`PUBLIC_ORIGIN=http://localhost:8081`, `RP_ID=localhost`, `API_ORIGIN=http://localhost:8082`,
`DEPLOYMENT_ENVIRONMENT` unset so nothing is exported), then open `http://localhost:8081`. Never test with paper's or
production's secrets.
