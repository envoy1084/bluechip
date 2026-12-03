# @bluechip/server

bluechip's API server and background work: Effect v4 on Node, Postgres through Drizzle ORM's Effect driver. It
implements `BluechipApi` from `@bluechip/domain` (Effect `HttpApi`) under `/api`, serves Telegram's updates, and runs
crons, workflows, entities and singletons on Effect's cluster engine. One image runs in roles (`ROLE`: `all`, or
`api`, `trading`, `automations`, `assistant`, `notify`, `control`; `src/roles/`). How the features fit together
(intents, routes, gas, lanes, the chain watch, the logs, plans and switches) is in the root
[AGENTS.md](../../AGENTS.md).

## Run locally

`pnpm dev` at the root runs the server with everything it needs. To run it alone, with the root's services and chain
already up:

```sh
cp .env.example .env.local        # then fill in the keys (below)
pnpm --filter @bluechip/server db:migrate   # migrations, the engine's database and the server's own user, no psql
pnpm --filter @bluechip/server dev
curl localhost:8080/health
curl localhost:8080/api/version
curl -N localhost:8080/api/events   # live events (Server-Sent Events)
open http://localhost:8080/api/docs  # API docs; the OpenAPI document is /api/openapi.json
```

The web app's dev server proxies `/api` and `/auth` to this server (`SERVER_ORIGIN`, default `http://localhost:8080`);
`localhost:3000/dev/connection` shows the connection live.

- `pnpm --filter @bluechip/server dev:fund <address> --usdc 1000 --eth 1` gives an address ETH and sends it USDC in a
  real transfer, so it arrives as a deposit (only with `NETWORK=local`).
- Locally the account pays gas in the local chain's ETH (`GAS_SPONSORSHIP=none`); deployed, Alchemy's Gas Manager
  sponsors it (`alchemy-bso`) and Circle's paymaster takes USDC on Base.
- Admins: `node src/bin/admin.ts add <name> <admin|support>`, then `invite <id>` prints a one-time enrollment link
  (24 hours); `session <id>` is for emergencies.

## Layout

- `src/modules/<feature>/`: a feature's services, HTTP handlers (`http.ts`), Drizzle tables (`tables.ts`) and crons.
- `src/platform/`: what features share: the database, the engine, the event log, HTTP middleware, keys, live events,
  rate limits, slots, object storage, switches, telemetry and Valkey.
- `src/roles/` and `src/main.ts`: the only place production layers are wired. Every cron and singleton is in
  `roles/Control.ts` (sweeps off with `SCHEDULES_ENABLED=false`), each worker's entities and workflows in
  `roles/Workers.ts`, every route in `roles/Api.ts`.
- `src/bin/`: `migrate.ts`, `admin.ts` and `dev-fund.ts`.

## Market

- Prices come from Alpaca (`src/modules/market/alpaca/`): a snapshot of every stock at start and every 5 minutes, its
  trade stream in between, announced to signed-in browsers at most once a second. Only the server holds the Alpaca
  keys; the free plan allows one stream connection per account, so local and deployed servers use separate keys.
- News comes from Alpaca's news stream, subscribed to the stocks automations watch, with the REST endpoint read every
  minute when the stream is refused. Stories are stored once each (`news_items`).
- Chainlink is read on demand (`ReferencePrices`), one multicall shared for 15 seconds.
- Market sessions and NYSE holidays (2026 to 2028) are in `src/modules/market/Calendar.ts`; add 2029 when NYSE
  publishes it. The stock tokens trade around the clock either way.
- On paper money, `src/modules/paper/` writes the feeds from Alpaca's prices (a 0.1% move or an hour old) and the
  faucet mints test USDC, both with the operator's key.

## Assistant

- `POST /api/assistant/run` is an AG-UI run: the history is read from the database, never from the client, and each
  model round is stored as typed parts when it ends. A turn runs at most 8 rounds on the plan's model
  (`assistant.model`: `ASSISTANT_SMALL_MODEL` on Free, `ASSISTANT_MODEL` on Plus and Pro);
  `ASSISTANT_SMALL_MODEL` runs every side task: titles, memory notes, summaries and automations' judgments. Each user's spend a day is the plan's `assistant.usdPerDay`.
- Tools (`packages/domain/src/tools/`) carry a risk level: `read` runs at once, `propose` creates intents, `configure`
  stores a card applied by `POST /api/assistant/cards/:id/confirm`, and `sign` prepares a request only a passkey
  completes.
- Tests run on `RecordedModel` (`test/utils/`): replies replayed by the user's message, so runs are exact and free.

## API

1. Define endpoints in `packages/domain/src/api/<Feature>Api.ts` and add the group in `packages/domain/src/Api.ts`.
2. Implement them with `HttpApiBuilder.group` in `src/modules/<feature>/http.ts` and add the layer to `ApiHandlers` in
   `src/roles/Api.ts`.
3. Errors are the domain's `Schema.TaggedError`s with an `httpApiStatus`; unexpected failures become
   `Internal { requestId }`. Clients send `x-contract-version`; a mismatch is `ClientOutdated` (426).

## Database

The schema starts from one migration, `drizzle/20261130171020_init`: the tables drizzle-kit generates, then
hand-written SQL for what it can't express: the monthly partitions of `events`, `audit_log`, `chain_events` and
`usage_events`, the append-only triggers on the logs, and the `bluechip_app` role. The server's database user is a
member of `bluechip_app`, which may read and write every table but only insert into the logs; migrations run as the
tables' owner (`MIGRATION_DATABASE_URL`, else `DATABASE_URL`). The engine's `cluster_*` tables live in their own
database (`ENGINE_DATABASE_URL`), made by Effect's migrations.

1. Edit the feature's tables in `src/modules/<feature>/tables.ts` (a new table is also exported from
   `src/platform/db/schema.ts`; custom column types in `src/platform/db/columns.ts`).
2. `pnpm --filter @bluechip/server db:generate` writes a new SQL migration under `drizzle/`.
3. Read the SQL and commit it with the schema change. Never edit a generated migration; write a new one.
4. `db:migrate` applies pending migrations and makes the logs' coming months; `db:studio` opens Drizzle Studio.

## Configuration

Every variable, with its local default and what it means, is in [`.env.example`](./.env.example); a deployment's are
in [`deploy/.env.example`](../../deploy/.env.example). The ones a local server needs filled in:

| Variable                                      | How                                                         |
| --------------------------------------------- | ----------------------------------------------------------- |
| `AGENT_KEY_ENCRYPTION_KEY`                    | `openssl rand -base64 32`; changing it loses agents' keys   |
| `AUDIT_IP_SALT`                               | `openssl rand -base64 16`                                   |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`       | `node scripts/bin.ts vapid --env apps/server/.env.local`    |
| `ALPACA_API_KEY_ID`, `ALPACA_API_SECRET_KEY`  | Alpaca market data (a paper account's keys are enough)      |
| `ANTHROPIC_API_KEY`, `VOYAGE_API_KEY`         | The assistant, its recall and help search                   |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME` | The bot (polling in development); without a token it is off |
