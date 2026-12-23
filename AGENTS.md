# bluechip repository guide

bluechip is a pnpm workspace written in TypeScript 7 with Effect v4, laid out like the Effect repository. Read this
file before changing anything, then load the [skills](#skills) that match the task.

## Contents

1. [Workspace map](#workspace-map)
2. [Getting started and commands](#getting-started-and-commands): local development, paper money, preview mode, the
   software passkey
3. [Validation](#validation)
4. [Conventions](#conventions): code, Effect, files and folders, web app layout, server layout, screens and copy
5. [Domain guides](#domain-guides): trades and intents, units, venues and routes, gas and sending, lanes, the chain
   watch, the event log and the audit log, owners and recovery, ledger and performance, agents and rules, the
   contracts, automations, plans, limits and switches, names, notifications, feedback, telemetry, product analytics
6. [Tests](#tests): layout, writing tests, chain and browser suites
7. [Deploy](#deploy)
8. [Repository scripts, tooling and dependencies](#repository-scripts-tooling-and-dependencies)
9. [Commits and pull requests](#commits-and-pull-requests), [Subagents](#subagents), [Skills](#skills),
   [Learning Effect](#learning-effect)

## Workspace map

Dependencies point inward: apps depend on packages, packages never depend on apps.

| Path              | Package            | What it is                                          |
| ----------------- | ------------------ | --------------------------------------------------- |
| `packages/domain` | `@bluechip/domain` | Ids, errors, live events, the HTTP API contract     |
| `packages/chain`  | `@bluechip/chain`  | Base from Effect: client, deployments, ABIs, owners |
| `packages/devnet` | `@bluechip/devnet` | A local Base for tests, per Vitest worker           |
| `packages/ui`     | `@bluechip/ui`     | The design system and the app's shared visuals      |
| `apps/web`        | `@bluechip/web`    | The TanStack Start web app                          |
| `apps/server`     | `@bluechip/server` | The Effect v4 HTTP server and background work       |
| `apps/uikit`      | `@bluechip/uikit`  | Every `@bluechip/ui` component with its states      |
| `apps/e2e`        | `@bluechip/e2e`    | The browser end-to-end suite (Playwright)           |
| `contracts/`      | –                  | Onchain policies in Solidity (Foundry, Soldeer)     |
| `content/help/`   | –                  | The help center's articles                          |
| `scripts/`        | `scripts`          | Tooling, one Effect CLI (`node scripts/bin.ts`)     |
| `deploy/`         | –                  | Dokploy's compose files, guide, env files           |

Every package and app is private; packages keep a publishable shape, each with its own public boundary. In
more detail:

- **`packages/domain`**: the server implements `BluechipApi` (Effect `HttpApi`, one group per `api/*Api.ts`), the web
  app calls it. Depends only on `effect`. It holds the pure decisions too: intents and their `WaitReason`s
  (`intents/`), routes and how one is chosen (`trading/Route.ts`), who pays gas (`gas/`), plans, entitlements and
  switches (`plans/`), the rules (`policies/`), automations, events, notifications and the wording the assistant and
  the app share.
- **`packages/chain`**: `ChainClient` (viem); each network's `Deployment` (`deployments/`: USDC, EntryPoint, the
  exchange, every stock with its pool and its price (a Chainlink feed or an `IPriceSource`), each token's and feed's
  decimals, bluechip's contracts, the fee its catalog lists, the explorer; `local` is Base's, `sepolia` paper's), read through `ChainDeployment`
  (from `NETWORK`), never module constants; the units at the chain's edge (`Units.ts`); shared ABIs; the account's
  owners and recovery sessions (`account/`); the exchange's candidate routes, the aggregators' calldata checks, route
  gas shapes, fills, prices and the fee's call (`feeCall`) (`market/`); in `policies/`, each network's catalog built from its deployment
  (`CatalogConfig.ts`: `catalogInit`, its address `catalogOf`), an agent's `TradeGuard` configuration from its spec and lane
  (`AgentConfig.ts`: `agentInit`, `packAgentConfig`, `agentConfigPointer`), the rules' encodings (`Rules.ts`),
  sessions, simulation, refusals and usage; Circle's paymaster (`gas/`); `DevChain` cheatcodes for the local fork.
- **`packages/devnet`**: Effect services over Anvil (`Anvil`, failing `DevnetError`). It starts from a state captured
  once from a fork (`state/devnet.state.gz`, built by `capture/` through `pnpm devnet:capture`) and keeps its clock at
  the real one (`Clock.keep`: on Base's hardfork Anvil dates each block 200 ms after the last). It holds:
  - every contract bluechip uses at its real address: WETH, cbBTC, Circle's paymaster, Base's L1 fee oracle, and
    every pool the deployment lists;
  - stand-ins for Kyber and 0x over the devnet's pools (`Aggregators`);
  - settable feeds, balances, pool prices and depth (`Devnet`, `DevnetTest`);
  - agents with locked v1 sessions sending on their lanes through Alto in safe mode (`TestAgents`);
  - software passkeys (`Passkeys`);
  - calls simulated at a later block time (`simulateAt`, `handleOpsCall`);
  - a devnet of a test file's own whose clocks can move ahead (`DevnetTest.layerIsolated`, `DevnetClock`).
- **`packages/ui`**: Tailwind v4 theme, base components on Base UI, bluechip's product components (`bluechip/`: the
  pieces a screen is built from, such as `route-breakdown`, `waiting-note`, `limit-notice`, `gas-mode-picker`,
  `switch-banner`, `plan-card`, `usage-meter`, `security-log-row`), motion and illustrations. A visual two screens
  share lives here, presentational and taking a `state` (`ready`, `loading`, `error`) where it can be in one.
- **`apps/server`**: one image in roles (`ROLE`: `all`, or `api`, `trading`, `automations`, `assistant`, `notify`,
  `control`; `src/roles/`). Postgres through Drizzle ORM (1.0 RC, Effect driver), reached through PgBouncer in
  transaction mode (no session state in app code); SQL migrations in `apps/server/drizzle/`: `setup` (the extension,
  the `bluechip_app` role, the logs' trigger function) and `post_setup` (the partitioned logs, grants, partition
  functions) are custom (`drizzle-kit generate --custom`), and between them and after, each schema change is one
  generated by `drizzle-kit`, never edited by hand. `src/bin/migrate.ts` also makes the engine's database and the
  server's own user from their URLs, so no deployment needs psql. Background work (crons, workflows, entities, singletons) runs on Effect's cluster
  engine on networked runners (`platform/engine/`): its own database (`ENGINE_DATABASE_URL`, `cluster_*` tables
  created by Effect's own migrations), 256 shards a group, each entity and workflow in a shard group
  (`ShardGroups.ts`). Valkey holds rate limits, prices, idempotent replies, switches' cache and live events.
- **`apps/uikit`**: a TanStack Router single-page app (`pnpm --filter @bluechip/uikit dev`, port 4000): the kit of the
  web app, in the web app's own frame, by product surface (`src/kit/registry.ts`: brand, foundations, primitives,
  money, agents, account, showcase). Each page shows the components its feature's screens are built from, each
  switched between its states in place (`StateSwitch`), never a whole screen. Its logos, illustrations, motion and
  social images copy as PNG and download as SVG, PNG at any scale, or MP4 (WebM where the browser can't write MP4)
  (`src/kit/export/`). Its `/social` page holds the web app's
  link previews and icons, which `node scripts/bin.ts og` renders into `apps/web/public/` (rerun it after changing
  them; the PNGs are committed).
- **`apps/e2e`**: the web app in Chromium against the real server and its own devnet, with a virtual passkey
  authenticator (`pnpm test:e2e`, see its README and [below](#chain-and-browser-suites)).
- **`contracts/`**: the audited core in `src/core/` (`TradeGuard`, an agent's session's policy in both slots, Smart
  Sessions' validation and `SessionHook`'s execution: [the contracts](#the-contracts); `Catalogs`, where each chain's
  catalog is published; their libraries in `src/core/libraries/`), the seams in `src/interfaces/`, and the plug-ins:
  venue adapters (`src/venues/`), the fee schedule (`src/fees/BpsFee`), `StandardRules` (`src/rules/`, its rules in
  `src/rules/standard/`); `RecoveryDelayPolicy` (`src/recovery/`, a recovery key's owner changes wait 48 hours) and
  Namera v2 policies. The core never imports a plug-in. All are deployed by CREATE2 at the same address everywhere
  (`script/config/Contracts.sol`), labels `v0` until the external audit, then `v1`. Paper money's exchange, feeds and tokens are in
  `src/paper/`. `contracts build` writes their addresses and ABIs to `packages/chain/src/policies/Deployed.ts`.
  `test/vectors.json` is a frozen fixture of the rules' behaviour and `test/encodings.json` the catalogs' and agents'
  configurations as they're signed, which `packages/chain`'s encoders must match. A change to their bytecode moves
  their addresses: rebuild, then `pnpm devnet:capture`, and update the gas snapshots
  (`node scripts/bin.ts contracts snapshot`). A new contract alone needs no capture: `pnpm devnet:deploy` adds what's
  missing to the captured state, as the capture would.
- **`content/help/`**: one Markdown file per article (`# Title`, then `## Section`s). The server's knowledge
  (`apps/server/src/modules/knowledge/`) chunks them by section for the assistant's `searchHelp`, refreshed at start
  and daily; write only what the app does today.
- **Probes and throwaway work** go in `research/scratchpad/` (`research/` is git-ignored, locally through
  `.git/info/exclude`): run with `node`, deleted afterwards. Never anywhere else in the repository.

## Getting started and commands

| Command                | What it does                                                           |
| ---------------------- | ---------------------------------------------------------------------- |
| `pnpm dev`             | Every local service in one terminal (below); `pnpm dev:stop` stops     |
| `pnpm check`           | Everything CI runs, in order. Run it before every push.                |
| `pnpm typecheck`       | Type-check everything with tsrs (TypeScript 7 + Effect diagnostics)    |
| `pnpm lint`            | oxlint with Effect's rules, and which way imports point (`lint:fix`)   |
| `pnpm format`          | Format with dprint (`format:check` only checks)                        |
| `pnpm test`            | Run every Vitest project once (`test:watch` for watch mode)            |
| `pnpm test:fast`       | The tests with no devnet or browser; with lint and typecheck, pre-push |
| `pnpm test:e2e`        | The browser end-to-end suite on its own stack (slow, not in `check`)   |
| `pnpm test:fork`       | Every chain flow on forks of Base, then Foundry's fork tests           |
| `pnpm test:load`       | The server's queries at scale (hundreds of thousands of automations)   |
| `pnpm contracts:test`  | Format check, lints and Foundry tests of `contracts/`                  |
| `pnpm contracts:build` | Build `contracts/` and regenerate `Deployed.ts`                        |
| `pnpm devnet:capture`  | Rebuild the devnet's state from a fork (`devnet:deploy` adds to it)    |
| `pnpm build`           | `tsc -b`, then each package's build                                    |
| `pnpm circular`        | Fail on import cycles between modules                                  |

`pnpm typecheck:tsc` runs the official `tsc` and is for CI. Agents use `pnpm typecheck`.

### Local development

Each app keeps only `.env.example` (committed) and `.env.local` (never committed); paper's and production's settings
live in `deploy/` ([Deploy](#deploy)). Copy each `.env.example` to `.env.local`:

- the root's: Docker Compose's fork RPC; `pnpm devnet:capture` reads the fork block there (needs `BASE_FORK_RPC_URL`);
- `apps/server`'s: `AGENT_KEY_ENCRYPTION_KEY` from `openssl rand -base64 32`, web push keys from
  `node scripts/bin.ts vapid --env apps/server/.env.local` and, for the Telegram bot, `TELEGRAM_BOT_TOKEN` and
  `TELEGRAM_BOT_USERNAME` (polling for updates in development);
- `apps/web`'s.

Then `pnpm dev` runs Postgres (databases `bluechip`, `bluechip_engine` and their tests'), PgBouncer (6432), Valkey
(6379) and an S3-compatible store (9000, SeaweedFS's gateway: MinIO no longer publishes images), the local chain (the devnet on Anvil, 8545, no RPC; its feeds and pools follow the
server's market prices every 15 s, and its state carries over between runs in `.data/devnet/`), the Alto bundler
(4337), migrations, then the server (8080; on the devnet without KyberSwap and 0x, whose stand-ins there can't run
their live routes), the web app (3000) and the component kit (4000). Ctrl+C stops everything;
`pnpm dev:stop` stops anything left running (`--all` stops Postgres too).

| Flag                       | Effect                                                 |
| -------------------------- | ------------------------------------------------------ |
| `--fork`                   | An Anvil fork of Base through your RPC, not the devnet |
| `--reset-chain`            | Start the local chain again from the capture           |
| `--no-chain`, `--no-uikit` | Skip those parts                                       |

Fork money: `pnpm --filter @bluechip/server dev:fund <address> --usdc 1000 --eth 1`. Tests need Docker Compose's
Postgres, PgBouncer, Valkey and storage, which the server's `globalSetup` starts (server tests use `bluechip_test`,
`bluechip_engine_test`, Valkey's database 1 and the `bluechip-test` bucket); chain tests run on the devnet. Run `pnpm devnet:capture` when bluechip
starts using a new contract.

### Paper money

Paper money is `NETWORK=sepolia`: Base Sepolia, test dollars at live prices. Its settings are `deploy/.env.paper`
(git-ignored, never printed), which every workstation command reads:

- `node scripts/bin.ts contracts deploy --network sepolia` deploys the paper contracts (`contracts/src/paper/`) and
  bluechip's policies with `OPERATOR_PRIVATE_KEY` and rewrites `packages/chain/src/deployments/Sepolia.ts`
  (`BASESCAN_API_KEY` there is for this command's source verification only).
- The server on paper needs the operator's key (it refuses to start without it, or with another): `modules/paper/`
  writes the feeds from Alpaca's prices every 15 s while the market trades (0.1% moves or hourly; `PaperFeeds`, a
  cluster singleton, off with `SCHEDULES_ENABLED=false`) and mints the faucet's test USDC (`modules/faucet/`,
  `GET`/`POST /api/faucet`, $10,000 a day per account; on `local` it sends from the devnet, on Base it answers
  `Forbidden`), one operator transaction at a time.
- Gas is Alchemy's (`BUNDLER=alchemy`; its endpoints follow the chain, `base-sepolia` here) with bundler sponsorship
  (`GAS_SPONSORSHIP=alchemy-bso`, the Gas Manager policy's type).
- A local server on paper runs on a database of its own, given ahead of the file (whose `DATABASE_URL` is a
  placeholder, and which never overrides a set variable), and must not take over the paper bot's updates, so leave
  the `TELEGRAM_*` lines out:
  `DATABASE_URL=postgres://… node --env-file=<(grep -v '^TELEGRAM_' deploy/.env.paper) apps/server/src/bin/migrate.ts`,
  then `src/main.ts` the same way. The web app: `pnpm --filter @bluechip/web exec vite dev --mode paper --port 3000`
  (modes `paper` and `production` read `deploy/.env.<mode>`, `envDir` in `apps/web/vite.config.ts`).

### Preview mode

For reviewing the UI: `pnpm dev:preview` runs only the web app and opens `/home?preview=typical`. With `?preview` (or
`?preview=newPerson`, `typical`, `heavy`; `?preview=off` leaves it) the app talks to a mock of `BluechipApi` served in
the browser from a made-up world (`apps/web/src/preview/`: the cast of each scenario in `world/cast.ts`, a slice per
area in `world/`, the mock's handlers in `server/`), with fake Face ID. The god mode panel (the pill in the corner, or
⌘.) switches the account, puts agents (on an earlier rules engine too), trades, automations, chats, the plan paid for
and its payments, and the account in any state, and slows, hangs or
breaks any area's requests. Only `client.tsx` loads it, in development (`pnpm lint` fails on any other import of
`preview/`), so it never ships. Tests in `apps/web/test/unit/preview/` decode every mocked answer with the real API: a
change to the API that the mock doesn't follow fails them.

### The software passkey

For driving the real app without Touch ID (an agent in a browser): in development, `?softPasskey` (kept in local
storage until `?softPasskey=off`) answers every WebAuthn prompt with a real P-256 authenticator in the page
(`apps/web/src/preview/softPasskey/`): none attestation, ES256 DER signatures with low S, counters, allow and exclude
lists. Its keys ("Owner 1", "Recovery key 1") live in local storage, so the account outlives reloads; a discoverable
sign-in with several keys asks which in a dialog (newest first), and the badge in the bottom-right corner lists them,
forgets them or turns it off. The server and the chain's `WebAuthnValidator` verify its signatures as any passkey's.
It loads like preview mode (only from `client.tsx`, in development, never with `?preview`).

## Validation

Use the narrowest validation that covers the change, then `pnpm check` before pushing:

| Change                            | Validation                                                                   |
| --------------------------------- | ---------------------------------------------------------------------------- |
| Source or tests                   | `pnpm lint:fix`, `pnpm format`, `pnpm test <file>`, `pnpm typecheck`         |
| A screen, a flow or the web's API | Then `pnpm test:e2e` (the affected specs)                                    |
| Contracts                         | `forge fmt` (in `contracts/`), `pnpm contracts:test`, `pnpm contracts:build` |
| Docs only                         | `pnpm format`                                                                |

Report every command you could not run.

## Conventions

### Code

Load the `effect-conventions` skill before writing or reviewing code.

- Name things for what they are in the domain, consistently: one name per concept.
- Use what exists before writing a helper: Effect (`Array`, `String`, `Option`, `Schema`, `Predicate`, …), then the
  workspace's own modules. Never create catch-all `utils` or `helpers`.
- Inline one-off logic; extract only substantial or reused logic into a specifically named module.
- Every export of a published package has TSDoc with `@since`, `@category` and `@stability`, and examples as
  `**Example** (Title)` sections with a `ts import.meta.vitest` fence. Export only what another module imports.
- Comments explain why, not what, and only where strictly needed (non-obvious reasons, invariants, external
  constraints); never restate the code.
- Separate logical blocks with blank lines: steps inside a function (read, check, write, return), groups of related
  declarations, so code reads in paragraphs.

### Effect

bluechip is written the way Effect writes Effect: read the analogue in `node_modules/effect/ai-docs` (or the reference
clone `~/.cache/effect-reference`) before inventing a shape.

- **Schemas own their codecs.** Never write `encodeX`/`decodeX` pairs or module-level
  `XJson = Schema.toCodecJson(X)` constants. JSON in Postgres is a schema-typed column (`jsonbSchema(AgentSpec)` in
  `apps/server/src/platform/db/columns.ts`), so rows carry domain values; other boundaries decode where the value
  enters (`Schema.decodeUnknownEffect(X)(input)`), with the schema written at the call.
- **Behaviour lives in services.** Logic that reaches for other services is a `Context.Service` with a `layer` (and a
  `layerNoDeps` when tests swap a dependency, `layerTest` for an in-memory version), built with `Effect.gen` and
  `Effect.fn("Service.method")`. Don't export free-standing effect functions that `yield*` services from a module of
  loose functions; group them into the service that owns the data (`IntentStore`, `AgentSessions`, `AuditLog`).
- **Inline one-offs.** A function used once is written where it is used. Extract only what is reused, or what names a
  domain concept worth a name, into a module named for that concept. Pure domain decisions (a calculation, a
  transition) stay pure functions in `packages/domain`, tested directly.
- **Rows to domain values** are mapped inside the service that owns the table, not in `*Records.ts` modules of loose
  functions.
- **HTTP handlers** take their services once:

  ```ts
  HttpApiBuilder.group(Api, "group", Effect.fn(function*(handlers) {
    const agents = yield* Agents
    return handlers.handleAll({ ... })
  }))
  ```
- **Errors** are tagged (`Schema.TaggedError`), failed with `return yield* new Error(...)`, and translated at the
  boundary that knows better (`Effect.catchTag`), never swallowed.

### Files and folders

Code is organized so a maintainer can find and review any change quickly.

- Keep every source and test file around 500 lines or less. When one grows past that, split it along logical lines
  (one feature, screen section or concern per file), never at an arbitrary line.
- Group files into folders by feature or domain, not by kind: `apps/server/src/modules/auth/`, `modules/accounts/`;
  `apps/web/src/features/agents/`, `features/stocks/`; a large page's sections in `apps/uikit/src/pages/<page>/`.
- Import modules directly; no `index.ts` barrels anywhere.
- Tests are split by tier, each mirroring the source tree ([Test layout](#test-layout)).

### Web app layout

`apps/web/src` is feature-first (after Bulletproof React):

- `routes/`: TanStack Router's route files only: `createFileRoute`, params and search validation, loaders, and a
  component that renders a feature's screen. No screen bodies and no `-components` folders (TanStack allows them; we
  keep one place per feature so routes stay thin).
- `features/<feature>/`: everything one feature owns: `screens/` (what routes render), `components/`, `hooks/`,
  `atoms/` (its queries and mutations) and `model/` (pure logic and wording, no React).
- Shared, for what two or more features use: `components/` (`layout/` holds the page frames), `hooks/`, `atoms/`
  (queries several features read: the user, stocks, portfolio, agents, activity), `lib/` (the API client and live
  events, passkey signing, amounts, wallet config: the chain is read through the server's `/api/rpc`, never a node of
  its own) and `providers/`.
- Screens build on the shared pieces rather than their own copies: `StatusPill` (`@bluechip/ui`) for every state, with
  its words from one map per concept in `lib/` (`intentStatus.ts`, `agentState.ts`, `automationWords.ts`,
  `activityText.ts`); `useAgentState` for an agent's pill and dot; `LoadProblem`, `IllustratedEmpty`, `SectionHeader`
  (`layout/`), `ConfirmDialog`, `WhoChip`, `FilterTabs` and `fields/`; `passkeyProblem` for a Face ID that didn't
  finish; times in the viewer's zone, named (`yourTime`, `dailyResetText` in `lib/localTime.ts`).

The web app builds on `@bluechip/ui` and is the source of truth for every screen: a piece two screens share moves
into `packages/ui` (and the kit), not into a second copy here. Its libraries, each for one job:

| Library                   | Used for                                                                                                                                                                                                                                                  |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@tanstack/react-form`    | Every form, validated by the domain's Effect schemas (no hand-written checks beside them)                                                                                                                                                                 |
| `@tanstack/react-hotkeys` | Shortcuts: ⌘K opens the command palette, G then A, P or S goes to agents, portfolio or stocks, A and D approve or decline the newest approval on the approvals page, ⌘Enter saves the automation editor; each is named in `meta` so the palette lists it  |
| `@tanstack/react-pacer`   | Debouncing and throttling: a live check or a preview that waits for typing to settle                                                                                                                                                                      |
| `usehooks-ts`             | Small browser hooks: `useInterval`, `useTimeout`, `useIntersectionObserver`                                                                                                                                                                               |
| `@tanstack/react-virtual` | A long list renders only the rows near the screen (the audit log, activity, the security log, a long chat, an automation's runs); `hooks/usePageTop.ts` gives the window virtualizer its `scrollMargin` and measures it again when content above it loads |

Imports flow one way: shared → `features` → `routes`. Features never import each other or routes, and shared code
never imports features. When a screen shows another feature's piece, its route composes them, passing the piece in as
a prop (the agent page's trade and activity sections, the app frame's sidebar and notifications).

Every route names its page in `head()` with `pageHead` (`lib/seo/`): `Portfolio | bluechip`, a public page's canonical
URL and its social image. Only production's public pages (landing, pricing, help, legal) are indexed; signed-in pages, paper
money and local are `noindex`. The build's network (`VITE_NETWORK`, `VITE_SITE_URL` for another origin) decides
`robots.txt`, `manifest.webmanifest` and production's `sitemap.xml`, written by the Vite config's
`bluechip:crawler-files` plugin (and served by `vite dev`) with the files for agents (`lib/seo/llms.ts`): `llms.txt`,
`llms-full.txt` and a Markdown twin of every public page (`/index.md`, `/help.md`, `/help/<slug>.md`, `/legal/*.md`),
linked from its head (`pageHead({ markdown: true })`). The help center (`features/help/`) publishes each
`content/help/*.md` at `/help/<slug>`, its sections anchored as the assistant cites them (`anchorOf`), dated from git.

The web app ships as static files: `pnpm --filter @bluechip/web build` (production's settings from
`deploy/.env.production`, or `--mode paper` for `deploy/.env.paper`) prerenders the public pages (`/`, `/pricing`, `/help`,
`/help/*`, `/legal/*`) to `dist/client/**/index.html` with their head, and writes `dist/client/_shell.html`, the SPA
shell (the root's `noindex` tags) for every other path. A new public page goes in `pages` in
`apps/web/vite.config.ts`. Serve `dist/client` with Caddy (the image's is `apps/web/Caddyfile`); the server has its
own domain (`VITE_API_URL`):

```caddy
bluechip.markets {
  root * /srv/bluechip/web
  try_files {path} {path}/index.html /_shell.html
  file_server
}
```

Paper's site can add `header X-Robots-Tag "noindex, nofollow"` for crawlers that never read the pages.

### Server layout

`apps/server/src` is ports and adapters, packaged by feature (after Effect's server fixture in
`node_modules/effect/ai-docs/src/51_http-server/fixtures/server/`, Cockburn's hexagonal architecture and package by
feature): a `Context.Service` is a port, a `Layer` its adapter.

- `modules/<feature>/`: one folder per feature: `accounts`, `activity`, `admin`, `agents`, `analytics`, `assistant`,
  `audit`, `auth`, `automations`, `chainwatch`, `channels`, `dev`, `events`, `exports`, `faucet`, `feedback`, `funding`, `gas`,
  `history`, `intents`, `journal`, `knowledge`, `ledger`, `market`, `memory`, `names`, `notifications`, `paper`, `performance`,
  `plans`, `policies` (saved templates), `portfolio`, `push`, `recovery`, `routing`, `rpc`, `sending`, `signing`,
  `system`, `telemetry`, `trading`. Each holds its services (`Agents.ts`, `AgentSessions.ts`), its HTTP handlers
  (`http.ts`), its Drizzle tables (`tables.ts`) and its crons.
- `platform/`: infrastructure the features share: `db/` (`Database`, columns, `schema.ts` gathering every table for
  drizzle-kit), `embeddings/`, `engine/` (runners, shard groups), `eventlog/` (`EventLog`, `EventConsumers`,
  `EventContext`, the monthly partitions), `http/` (middleware, health, `Idempotency`),
  `keys/` (`Keys`, the one port private keys go through), `live/` (`LiveEvents`, over Valkey), `namera/`,
  `ratelimit/` (`RateLimits`), `slots/` (`Slots`: how many of a key's go at once, across runners), `storage/`
  (`ObjectStorage`: exports and archived history), `switches/` (`Switches`), `telemetry/` (exporters,
  tracer, metrics, the web app's telemetry proxy), `valkey/`. `config/` holds `AppConfig`, `Role`, logging and the
  release.
- `Platform.ts`, `roles/` and `main.ts` (the process for `ROLE`) are the composition root, the only place production
  layers are wired: `roles/Features.ts` (every feature's services, wired to each other), `roles/Api.ts` (every route,
  Telegram's updates and the middlewares), `roles/Workers.ts` (each worker's entities, workflows and consumers),
  `roles/Control.ts` (every cron, singleton and shared consumer; sweeps off with `SCHEDULES_ENABLED=false`,
  `roles/Schedules.ts`) and `roles/Roles.ts` (a role's process). Every entity, workflow, cron and singleton names its
  shard group (`inGroup`, `shardGroup`), so a split deployment runs it where its role hosts it. `bin/` holds the CLI
  entrypoints.

Modules use `platform/` and other modules' services and tables, never another module's `http.ts`; `platform/` never
imports `modules/` (except `platform/db/schema.ts`).

### Screens and copy

The web app is the source of truth for every screen, and the component kit (`apps/uikit`) shows its parts: each
`@bluechip/ui` component the screens are built from, on the page of the surface it lives in, its states switched in
place (`StateSwitch`), with when to use it (`apps/uikit/src/kit/`, pages listed in `kit/registry.ts`); never a whole
screen. A new component or state goes in the kit with the screen that uses it. The kit's examples are marked as examples; the web app never shows
example data: real data or an honest empty state.

Copy says **rules**, never policies ("A rule stopped a trade"), and sponsored gas, never free gas. Copy never uses a
middle dot (`·`) as a separator. Write it as people speak: a sentence, commas or joining words
("Chainlink $152.04, 0.3% apart", "Locked with Face ID until 21 Feb", "$50 of Nvidia").

## Domain guides

### Trades and intents

Every trade, yours or an agent's, is an **intent** (`packages/domain/src/intents/`,
`apps/server/src/modules/intents/`): who asked, who signs (the agent's key or your passkey), the trade, why, what was
decided and how it ended.

- An agent's intent runs as an `ExecuteIntent` workflow whose steps go through the account's `AccountDesk`, one at a
  time per lane ([Lanes](#lanes)): over the agent's most at once it waits for your approval; otherwise it is planned
  ([Venues and routes](#venues-and-routes)), simulated as the agent, then sent by the agent's key, or blocked with the
  refusing rule in words, or left waiting. A decision is one of `Passes`, `OverLargestTrade`, `Ask`, `Refused`, `Wait`
  (with a `WaitReason` and the time it tries again), `Limited` (the plan's limit, [below](#plans-limits-and-switches))
  or `Switched`.
- A wait is never a failure. The `WaitReason`s (`packages/domain/src/intents/Intent.ts`, worded in
  `apps/web/src/lib/waitWords.ts`): `pricesPaused`, `pricesStale`, `noGas`, `gasPrice` and `gasSpent` (the agent's gas
  budget), `dayEnding` (the last minute of a UTC day, when an operation's daily limits would roll over), `unavailable`
  (Base isn't answering), `cash` and `shares` (what it needs is held for another of the account's trades in flight,
  `Reservations`) and `sponsoredGas` (the month's sponsored gas is spent and the gas setting doesn't pay from cash).
- A plan of several trades (an automation's run) is one batch (`batch_id`) in waves (`waves` in
  `packages/domain/src/intents/Batch.ts`, one leg per stock, since `TradeGuard` judges each stock's net move, up to 8
  trades within the agent's most at once): the desk sends a wave's legs in one operation, after the plan's earlier
  waves, routing the splits that gain least as single routes when the wave would pass `TradeGuard`'s 8 venue calls
  (`unsplitFor`), and decides them one by one when the batch as a whole doesn't pass; approving one of a batch prepares
  its other waiting legs for the same signature. Chat shows a wave's trades as one card.
- Your own trades and approvals are prepared for your passkey and sent by `Trades` (`POST /api/trades/route` previews
  the route and gas before Face ID). Several asked for together are one plan (`Intents.createPlan`, the assistant's
  `proposeTrades`): yours one operation for one signature, sells first; an agent's in waves. A switch the assistant
  proposes is its sale plus a buy of the other stock with the least the sale brings, so the ledger counts two plain
  trades. A switch leg (an agent's, or one you approve) goes as one trade, stock for stock (`trades.switch_to`), and
  fills as two (`TradeLedger.settle`): a sale at the sale's reference price and a buy of what arrived for the same
  dollars, the switch's costs on the buy and its gas on the sale. Each owner operation takes a nonce key of its own (Kernel's last two key bytes), so operations prepared before
  any is signed never collide.
- Before an operation is signed, the cash or shares it needs are held in `Reservations` (read on chain, less every
  other live hold of the account, each until a time); a hold is released at the receipt or a refusal. An agent's
  operation holds under its first intent; one you signed (your trades, a withdrawal) under its signing request, as it is
  sent, whatever the agents hold (`force`), so their lanes wait for it.

- Every trade pays bluechip's fee (`packages/domain/src/trading/Fees.ts`): the plan's `trading.feeBps`, capped at the
  catalog's maximum (`Entitlements.feeBps`), in one `feeCall` to the deployment's recipient, the operation's last
  call. A buy pays it from its amount (`routedAmounts`: "$50 of Nvidia" spends $50, fee included), a sale on its route's
  minimum out, a switch on its value from cash; an operation of several trades pays only on its larger side, as the
  guard measures it (`legFees`). Each trade keeps its share (`trades.bluechip_fee`, `fee_bps`, the route plan's `fee`):
  in a buy's cost basis and off a sale's proceeds in the ledger, expected by reconciliation, never read as a fill.

Never send money any other way; new sources (the assistant, automations, chat platforms, MCP) create intents through
`Intents`.

### Units

The app counts USDC in 6 decimals, shares in 8 and prices in USD × 1e8 per share (`packages/domain/src/market/Units.ts`),
whatever a chain's tokens and feeds use. Each `Deployment` declares its decimals (`usdcDecimals`, each stock's
`decimals` and its feed's, each hop token's and its feed's), and `packages/chain` scales between the two where it reads
or writes the chain (`Units.ts`: `toRaw`, `fromRaw`, `scale`): balances, quotes and routes, calls and minimum outs,
fills, deposits, withdrawals, feeds and sources, the catalog and an agent's cash and share limits. Rounding takes the
safe side: what the account sends and a limit round down, a minimum out rounds up, a balance or a fill read rounds
down, what counts against a limit rounds up. A hop token (WETH, cbBTC) has no unit of the app's: a path's middle
amounts stay the chain's. Never write `10n ** 6n` or a feed's 8 for a chain amount anywhere else.

### Venues and routes

A trade is routed, and the route is recorded with its intent (`intents.route`, `intent_routes`; the web app's
`RouteBreakdown`). An agent's `venues` rule says where it may trade: `pools` (Aerodrome's, through Slipstream's
venue adapter: the stock's own pool, or a path through WETH, cbBTC or USDC, up to three hops, where the deployment lists
every pool along the way), `kyber` and `zeroEx` (aggregators, whose routes their venue adapters read only at their outer
layer, so an agent using one needs a weekly loss limit: `AGGREGATORS`). People pick Best price (all three) or Aerodrome
only; paper money offers Aerodrome only. A route's legs say which way it went (`RouteVenue`: `single`, `paths`,
`kyber`, `zeroEx`; `venueOfRoute` maps one to its venue).

- **Candidates** (`packages/chain/src/market/Candidates.ts`, `poolRoutes`): the pool routes the agent's venues allow,
  each leg with the gas shape of its calls (`shapeOf`, `SHAPE_GAS`).
- **`RoutePlanner.plan`** (`apps/server/src/modules/routing/`): candidates are the pool routes at the whole amount, a
  split of the two best in tenths (one leg per venue), and each aggregator's route. `PoolQuotes` reads every hop in one
  Multicall (cached per block in Valkey for 30 seconds). `AggregatorQuotes` asks KyberSwap (`/routes`, then
  `/route/build` for the account) and 0x (AllowanceHolder, only with `ZEROEX_API_KEY`): each gets 800 ms behind a
  circuit breaker, its calldata is checked (`checkKyberRoute`, `checkZeroExQuote`), and neither runs on paper money
  (`AGGREGATORS_ENABLED=false` turns them off elsewhere). A candidate an aggregator couldn't give is rejected with a
  `Rejection` (`noSlippageTerms`, `otherSettler`, `quoteFailed`, `timedOut`, `notAllowed`).
- **Choosing** is the domain's `choose` (`packages/domain/src/trading/Route.ts`): the most after gas, except that the
  exchange's single pool wins when it is within 0.01% of the best (`Choice`: `mostAfterGas`, `singlePoolWithinBp`,
  `onlyCandidate`). Gas is each shape's measured gas at the base fee plus the L1 fee, in the output token, whoever pays
  it. `minOutOf` sets the minimum out from the agent's price collar, and the deadline is the latest block plus 180
  seconds.
- Never choose or price a route anywhere else; the web app only words what the plan says (`routeWords.ts`,
  `venueWords.ts`).

### Gas and sending

Every operation, an agent's or the owner's, is paid as `GasPolicy` decides (`apps/server/src/modules/gas/`).
Operations are of a `kind` (`packages/domain/src/gas/Gas.ts`): `safety` (pausing, removing, cancelling a recovery) and
`owner` (passkeys, recovery keys, an agent's lock, and everything you sign with your passkey: your own trades, an
agent's trade you approve, withdrawals, which `OwnerOperations.submit` pays as `owner`) are always sponsored and count
against the month; an agent's `trade` follows your gas setting (`payerFor`):

| Gas setting (`GasMode`)        | Pays                                                                           |
| ------------------------------ | ------------------------------------------------------------------------------ |
| `sponsoredFirst` (the default) | Sponsored while the month's budget lasts, then USDC through Circle's paymaster |
| `usdcOnly`                     | USDC through Circle's paymaster, always                                        |
| `sponsoredOnly`                | Sponsored only: once the budget is spent, trades wait as `sponsoredGas`        |

- **Sponsored** means bluechip's bundler sponsorship (`GAS_SPONSORSHIP`, Alchemy's Gas Manager) within the plan's
  month (`gas.sponsoredUsdPerMonth`, $1 on free) and everyone's day (`SPONSORED_GAS_USD_DAY`), and only while the
  `sponsorship` switch is on. `decide` locks the user's row, adds the live holds (`gas_reservations`, the most an
  operation can cost) and holds the operation's; `record(tx, paid)` books the true cost on the `gas.sponsoredUsd` or
  `gas.usdcUsd` meter and writes `GasPaid`. The modes a plan offers are `gas.modes`; `GET`/`PUT /api/gas` read and
  change the setting (`Forbidden` for a mode the plan or deployment doesn't offer: Circle's paymaster is Base only,
  `CIRCLE_PAYMASTER`, so paper money offers sponsored only).
- **Costs** are pure (`packages/domain/src/gas/Costs.ts`): `maxCostWei` (limits times max fee, the L1 fee and 8% when
  sponsored, what a hold takes) and `operationCost`, what an included operation was charged and to whom, from the payer
  decided when it was sent (`user_operations.payer`, never guessed from the receipt) and how the deployment sponsors:
  Alchemy's bundler, the operation's share of settling the bundle plus Alchemy's 8%; Alchemy's paymaster, its
  `actualGasCost` plus 8%; Circle's paymaster, the USDC it took (`circleUsdcOf`, from the operation's transfers); nothing
  sponsoring (`GAS_SPONSORSHIP=none`, local), the account's own ETH, recorded as payer `account` and on no meter.
  `GasPolicy.record` prices and books it and returns it, so the ledger and `IntentSettled` read the same cost; ETH's
  price is read with retries (`ethPriceOrNull`), and a charge whose dollars still aren't known is booked from Alchemy's
  bill. The ledger keeps every trade's gas and who paid (`trades.gas_paid_by`), and performance counts only gas the
  person paid. An agent's own gas budget (the `gasBudget` rule, ETH a day) is a separate, onchain cap.
- **Alchemy's bill** (`GasBilling`, hourly in `control`, with `ALCHEMY_ACCESS_KEY`, an access key for the Gas Manager
  Admin API): the policy's sponsorships of the last three days, each mined one's `confirmedTotalUsd` written to
  `user_operations.billed_usd` beside what bluechip worked out; an operation over a tenth (and a cent) apart is logged
  and counted (`bluechip.gas.billing_drift`), and `bluechip.gas.billed` sums the bill.
- **`Sender`** (`modules/sending/`) is the only way an operation leaves: the `user_operations` row is written first (a
  hash already there is never sent again); while the bundler is unhealthy (`Bundlers.healthy`) only `safety` goes
  out; agents' and automations' operations wait their turn at `SEND_RATE`; at most 4 of an account are in flight
  (`IN_FLIGHT_PER_ACCOUNT`, counted under an advisory lock on the account, waiting up to `SEND_SLOT_WAIT`, and never
  past 30 s before the operation's swaps' deadline, before failing as `noSlot`, when an agent's legs are decided again);
  a dropped operation is sent again once with fresh fees. `Sender.follow` reads the receipt (`Receipts.await`, up to
  `RECEIPT_WAIT`) and its true cost becomes `GasPaid`; an operation is dropped only once it is proven gone
  (`Receipts.gone`: the bundler doesn't hold it and its nonce is still free or another operation's), and a slow or
  unreadable receipt keeps it pending (`bluechip.user_ops.unresolved`). Holds (cash, shares, gas) last
  `Sender.holdFor`: the slot wait, the receipt wait and 5 minutes; a gas hold is priced at the market's fees with its
  L1 fee (`GasPolicy.maxUsd`), and an agent's trade waits as `unavailable` while ETH's price can't be read.

### Lanes

Every agent has a **lane**: a number given at creation (`max + 1` in its account, never given again), which is the
nonce key of its operations (the agent's signer runs on it), so two agents of one account send at once without colliding on a
nonce. The lane is in the agent's configuration (`SessionAgent`: its `agentKey` and lane), and `TradeGuard` refuses an
operation whose nonce key ends with another lane, so one agent's key can't take another's sequence. The desk is per `account:lane` (`deskOf`; `owner` for your own trades); the chain watch, sessions and
`agentKey` (the usage key every session of one agent shares) stay per agent. Alchemy's bundler holds at most 4
operations of an unstaked sender, which `Sender` enforces per account.

### The chain watch

bluechip never follows every block of Base (`apps/server/src/modules/chainwatch/`). What the chain did to the accounts
is written once each through `ChainFacts`, as a `chain_events` row (partitioned by month, correctable) and its event
(`packages/domain/src/events/Chain.ts`), from a block `CONFIRMATIONS` deep:

- **`Receipts.await(userOpHash)`**: our own operations, by hash: the bundler's receipt, then the bundle's for its price,
  L1 fee and calldata (`UserOperationIncluded`).
- **`ChainWatch`**: a `control` singleton holding one WebSocket (`BASE_WS_URL`): USDC `Transfer` logs to the accounts'
  addresses, every listed stock's transfers into and out of them (`ChainFacts.stockTransfer`, `TransferSeen` in
  shares, so reconciliation finds a stock moved outside bluechip within a minute), `CHUNK_SIZE` accounts a subscription,
  and `RecoveryDelayPolicy`'s events. USDC from outside bluechip
  (`isOwnCounterparty`, and not the account's own operation) is also `DepositReceived`. A session subscribes, then
  backfills from its cursors (`chain_watch_cursors`) with `eth_getLogs`; every `CHAIN_WATCH_SWEEP` (5 minutes: each read costs RPC credits, and the socket already delivers) it sweeps the blocks since its
  cursors the same way and moves them only over what a sweep read; new accounts join within seconds; a removed
  log deletes its row and writes `ChainFactReverted`.

Tests run the watch on the devnet over Anvil's `ws://` (`CONFIRMATIONS=0`), and a reorganisation (`anvil_reorg`) only
on a devnet of the file's own.

### The event log and the audit log

Everything that happens is written once, append-only, in the transaction of the change it tells:

- **Events** (`packages/domain/src/events/`, `apps/server/src/platform/eventlog/`): `EventLog.append(tx, event, owner)`
  in the caller's transaction, then `wake` after it commits (`write` does both for a change on its own). The envelope
  (cause, correlation, trace, request) comes from `EventContext`: the request middleware sets it, `withCorrelation`
  names a chain of work (an automation run), and consumers set each handled event as the cause of what they write.
  `events` is partitioned by month (`EventPartitions`, at migration and daily) and refuses updates and deletes: its
  trigger, and the server's database role (`bluechip_app`, which may only insert into the logs; months are made and
  dropped through the owner's `bluechip_ensure_partition` and `bluechip_drop_partition`).
- **Consumers** are `Consumer`s run by `EventConsumers` (`consume` in a role, `drain` in tests): one cursor per
  group and bucket, the handler in the transaction that moves it, each user's events in order, at least once
  (idempotent by event id). Projections read this way rebuild by replay (`ActivityProjection.rebuild`); live fanout
  turns each event into `Changed { eventId, areas }` (`areasOf`), and a stream reconnecting with `after` starts with a
  `Resync` of what it missed.
- **Audit** (`apps/server/src/modules/audit/`): `AuditLog.record(tx, entry)` for every action taken for a user, by
  anyone or anything, chained per user (`audit_heads`, the domain's `chainHash`); `AuditVerifier` walks every chain
  daily, `SupportAccess.open` records support's every look with its reason. `audit_log` is partitioned and
  append-only too; the client is a salted hash (`AUDIT_IP_SALT`) and a browser family, never an address.

Every feature writes its events and audit entries this way.

### Owners and recovery

The account's owners are passkeys on Namera's `WebAuthnValidator` (Kernel's root validator) with a threshold of one:
any of them signs, so signing requests accept any active owner and build the account at its stored address. Adding or
removing an owner is one owner operation (`account/Owners.ts`); the last one can't be removed.

A recovery passkey is a Namera session (`account/Recovery.ts`) that may only ask for owner changes and make them
through `RecoveryDelayPolicy`, which returns the request's due time as `validAfter` and its lapse 14 days later as
`validUntil`: the 48-hour delay is enforced onchain, and only Smart Sessions (`MULTIPLEXER`) may consume a request.
bluechip's guard key (sealed like agents' keys) may only cancel a request, so any signed-in device or Telegram can
cancel without Face ID. A compromised server can cancel recoveries, never start or speed one. Requests are also read
back from the chain (`RecoveryStore.openOnchain`): one made outside bluechip is announced, and `Recoveries.cancel` and
removing the recovery key cancel every open one by hash.

Testing it: Alto checks `validAfter` against the wall clock, so chain tests prepare a due recovery as it would be later
(`TestAgents.sessionFor` with `secondsAhead`) and simulate the EntryPoint at that time (`Devnet.simulateAt`). Never
move the shared devnet's clock or revert a snapshot, which every suite sharing the worker's Anvil would see (on Base's
hardfork Anvil never moves its clock back). A test that needs time to pass runs on a devnet of its own: server tests
on `TestUsers.layerIsolated` (or `TestAgents.layerIsolated`, `TestRecovery.layerIsolated`), whose `TestClocks` moves
the chain, Alto and the server ahead together, as the due recovery's test does.

### Ledger and performance

Every fill goes to the ledger (`apps/server/src/modules/ledger/`) from `TradeLedger.settle`: its costs (its route's
pools' fees, compounded per hop and weighted per leg (`routeFeePips`; an aggregator's leg counts none), slippage against the trade's Chainlink reference, gas from the receipt), then its stock's lots rebuilt FIFO from
that stock's fills and adjustments (`replay` in `packages/domain/src/ledger/Lots.ts`), then the day's `pnl_daily` rows.
The ledger is always a replay, so backfill and repair are the same code (`Ledger.repair`, at startup and hourly).

`Reconciliation` compares an account's balances on chain with its ledger a minute after the chain watch sees its money
move (`ReconcileOnEvents`), and every account's once a day (`ReconcileSweep`): USDC the watch saw arrive from outside
(`DepositReceived`) is a deposit (the `deposit` notification), anything else is a flagged adjustment with a
`balanceUnexplained` alert (`RECONCILE_ENABLED=false` turns the sweep off; tests call `check` and `runDue` per user). The
USDC Circle's paymaster takes for gas is no fill's (`TradeLedger.receiptsOf` leaves its transfers out) and is taken off
the expected cash from `user_operations` paid `usdc`. `Performance` reads it all for the
API, the pages and the assistant's read tools. Never compute profit, cost basis or costs anywhere else.

### Agents and rules

An agent is a session key carrying onchain policies; nothing offchain limits it. People read them as **rules**: the
code says policy (`packages/domain/src/policies/`, `PolicyId`), every word shown to a person says rule ("A rule stopped
a trade"), never policy. Its definition is an `AgentSpec`
(`packages/domain/src/policies/`): the catalog's policies with their configurations. bluechip decides on an operation
by simulating it as the agent (`simulateAsAgent` in `packages/chain/src/policies/`) and reading the chain's answer;
never write a TypeScript copy of a contract's rule.

Every session of one agent (its lock, each change, each renewal) carries the same `agentKey(agentId)`
(`packages/chain/src/policies/Session.ts`): `TradeGuard` keys the day's cash by it, `StandardRules` its rules'
state, and Namera its trade count and gas budget (`usageKey`), so a renewal keeps what the agent spent and traded
today. Removing
an agent deletes its automations and its expiry pauses them, in the transaction of the agent's change
(`AgentStore.save`).

**Sessions bluechip didn't make.** Smart Sessions holds an account's sessions by permission id, and an app or a key
other than bluechip's can enable one. `ForeignSessions` (`apps/server/src/modules/agents/`) reads every account's
(`Grant.list`) once a day (`ForeignSessionsCron`, 05:00 UTC) and compares them with the ones bluechip made: its agents'
(`agent_sessions.permission_id`), the recovery key's and the guard's (rebuilt with `RecoveryOperations.sessions`).
One it didn't make is told once (`ForeignSessionFound`, the `foreignSession` security notification) and listed
(`foreign_sessions`, `GET /api/agents/foreign-sessions`) until the account no longer holds it; Remove all agents removes
them too, by permission id (`removeSessionCalls`), never the recovery or guard sessions.

Every session records the contracts it was locked with (`agent_sessions`: `contracts_version`, `trade_guard`,
`standard_rules`, `session_hook`; `SessionContracts`, read with `contractsOf`), and everything read about it goes there,
never to the deployment's current ones: its usage (`readUsage`, `readSpent`), simulation as the agent
(`simulateAsAgent`), refusals (`refusalOf`, `refusalFrom`) and rebuilding its Namera session (`nameraSession`). A
deployment lists its contract versions by label (`Deployment.contracts`: `current`, `versions`; `currentContracts`,
`sessionContracts`), and only `current` compiles new locks, changes and renewals.

**Moving agents to new contracts.** The guard and its plug-ins are immutable, so a new version is new addresses (a
`versions` entry, then `current`), and an agent moves only when its owner signs a new session: its next change or
renewal compiles against `current`, swapping the guard in both slots: a change or renewal is one update of the session in force (`changeCalls`, Namera's
`Grant.updateCalls`), the same key and permission, removing the old guard's policies and adding the new ones, and a
renewal moves its window 90 days (an expired one too), so the agent never has two guards to spend on. Until then the agent reports `upgrade: { from, to }`, the agents page offers
"A newer rules engine is available" (`POST /api/agents/upgrade`, `AgentUpgrades`: every active agent behind, up to
`MAX_AGENTS_UPGRADED`, its rules, key and end unchanged, in one owner operation for one Face ID, never counted against
`sessions.installsPerMonth`), and the change review says "Moves it to the latest rules engine". The contracts carry an
agent's ledgers to the release it moves to: the configuration's `carry` (never packed) names the release it leaves
(its guard, hook and which of its rule sets fills which), and when the execution slot is configured the new guard takes
today's cash from the old one (`IGuardLedger.spent`) and each rule set its ledgers (`IRuleSet.carry`: the slippage
budget decayed to now, each token's units today), keeping the larger (an answer past a ledger's 128 bits counts as the
most it holds), so a hostile or wrong source only makes the agent stricter. The server records the release a session
moved its agent from (`agent_sessions.moved_from_*`, `SessionContracts.movedFrom`, set by `nextContracts`), and every
later session on the same release keeps it, so its policies compile exactly as installed (Namera removes a policy only
by an exact match) and carrying again only keeps the larger. A move lands as the agent's change (`AgentChanged`), and
counts `bluechip.agents.moved` and `agent_moved`. Sessions on contracts before `v0` are never moved.

To add a policy:

1. **Contract.** A rule is a library in `contracts/src/rules/standard/` with its settings, a `check` over the operation's
   `Outcome` (USD × 1e18) and its own errors; `StandardRules` gives it a kind in its encoding, a case in `validate`
   (its settings' range, what it needs and whether it bounds loss) and one in `check`, with Foundry tests and a gas
   check. A different family of rules can be a rule set of its own (`IRuleSet`), named in an agent's configuration
   without changing `TradeGuard` ([the contracts](#the-contracts)). Another kind of policy is its own contract, or one
   of Namera's. `pnpm contracts:build`, then `pnpm devnet:capture`.
2. **Domain.** A module in `packages/domain/src/policies/` made with `Policy.make`: id, kind, copy (title, summary,
   aliases and examples for the assistant), a config Schema, a `Field` hint per config field (the web's generic editor
   and the range check use them), defaults, cross-policy `validate`, `describe` and `compare`. Register it in
   `POLICIES` (`AgentSpec.ts`), in the order `StandardRules` runs them. Add it to templates where it belongs.
3. **Chain.** A rule's entry in `RULES` (`packages/chain/src/policies/Rules.ts`): its kind in `StandardRules`, its
   body from the spec (each field at its width, USD × 1e18, one value per agent asset for a rule about each stock) and
   a sentence per error. Another kind of policy is compiled in `Session.ts` (`compileSession`), with its usage in
   `Usage.ts` if it counts something. The encodings must match the contracts' byte for byte: add the rule to
   `contracts/test/encodings.json` and `packages/chain/test/unit/policies/Encodings.test.ts`.
4. **Tests.** The domain's conformance test (`packages/domain/test/unit/policies/Conformance.test.ts`) checks it once
   registered; add its own table beside it (as `UnitLimits.test.ts`) and its refusal on the devnet to
   `packages/devnet/test/integration/TestAgents.test.ts`.
5. **Web.** A dedicated editor only if the generic one built from its fields isn't enough.

### The contracts

An agent's onchain limits are one contract, `TradeGuard` (`contracts/src/core/`), installed in both of its session's
slots with one configuration: Smart Sessions runs `checkUserOpPolicy` before the operation (a refusal fails
validation, so the bundler drops it at no cost) and `SessionHook` runs `preCheck` and `postCheck` around its calls. It
has no owner and no admin key. The guard is orchestration over its libraries (`core/libraries/`: `Calls` for the price
updates and fee around the legs, `Legs`, `Allowances`, `Moves`, `Value`, `CashLedger`), and two modules fixed in its
constructor, audited with it and never replaceable on their own (a new module is a new guard): `AgentConfigs`
(configure time only: checks a configuration against its catalog and rule sets and stores it, content-addressed; the
guard keeps only the pointers it returns) and `Pricing` (after the calls, by `STATICCALL`: the sequencer, cash's price
and the quotes the outcome needs). Each keeps 2 KB of EIP-170's 24,576 bytes free (`test/unit/script/Sizes.t.sol`: at
most 22,528). Everything that varies is a plug-in it reads, each immutable, pinned by address in what the
account's owner signs:

- **A catalog** (`core/libraries/Catalog.sol`, `0xC3`, published once through `Catalogs.publish`, content-addressed):
  the chain it's published on (so the same catalog on two chains is two addresses), one cash token (optionally
  priced), its sequencer feed and grace, up to 65,535 assets (token, decimals, price kind `UNPRICED`, `CHAINLINK` or
  `SOURCE`, market hours `ALWAYS` or `US_EQUITY`, flags: `CASH_LIKE`, for rule sets, the rest reserved and refused),
  its venues (adapter, target, settings) and its fee schedule (or none). Every venue adapter, price source and fee
  schedule must answer ERC-165 for its interface (`InvalidPlugin`), and every rule set when a configuration names it
  (`NotARuleSet`). Listing a stock or a venue, or another chain, or changing the fee's recipient or maximum, is a new
  catalog.
- **A price source** (`IPriceSource`): prices an asset Chainlink doesn't (Pyth, Data Streams, a pool's average). An
  operation may start with its `update` calls: the executor asks `PriceReports` (`modules/market/`, a port with only a
  test layer until a pull oracle is listed, read with `Effect.serviceOption`) for each sourced price the agent reads
  and prepends them (`priceUpdateCalls`).
- **A venue adapter** (`IVenue`, `venues/`): reads one **leg**, up to `MAX_SETUP` (3) setup calls then a call to the
  venue, into what it trades, checking that it pays the account and asks a minimum out, and lists any allowance its
  setup gives other than by ERC-20 `approve` (Permit2's). Slipstream (single pools and paths, transparent), Kyber and
  0x (opaque: an agent using them needs a rule that bounds its loss) each take one exact approval (`ApproveCalls`).
- **A rule set** (`IRuleSet`, `StandardRules`): judges each operation's `Outcome` after the calls; `validate` says what
  its rules need (portfolio scope, prices) and whether they bound loss.
- **A fee schedule** (`IFeeSchedule`, `fees/BpsFee`): who bluechip's fee pays (`recipient`, read once at publish, never
  zero) and the most one operation may pay (`maxFee`, from the `Outcome` the rules see). `BpsFee`'s settings are
  `(recipient, maxBps)`: at most `maxBps` of what was traded (the cash a buy spends or a sale brings, the value a
  switch sells), 50 on paper, local and Base (`Deployment.fee`; Base's recipient is a placeholder until mainnet's
  Safe). The plan's rate is the server's, up to it.

An **agent's configuration** (`core/libraries/AgentConfig.sol`, `0xA3`, signed at its lock and at each change,
content-addressed) starts with its bindings, whose agent it is (its key, its lane, the hook), then its terms: its
catalog and the assets (up to 64, some tradable, by two-byte catalog index) and venues (up to 16) it uses from it, its
direction (buy, sell or both), its scope (what it trades, or the whole portfolio), how old a price may be, the most
legs per operation, the most cash per operation and per UTC day and its rule sets. `AgentConfigs.termsOf` hashes the
terms alone: two configurations with the same terms limit their agents the same way. Values are USD × 1e18; amounts
are raw in each token's decimals.

What the guard keeps whatever an adapter or rule set says: each session runs it after its calls too (validation finds
this session's own execution slot, `SessionHook`'s `keccak256(abi.encode(id, index))`, holding the same configuration,
so no session runs the guard's validation without its checks after the calls, and another session of the agent can't
lend them; the hook is `SessionHook`'s address, fixed in the guard's constructor, and a configuration naming another
is refused); every operation
is a batch that reverts as a whole when a call fails; legs' amounts that would overflow fail validation rather than
revert it; a setup touches the agent's tokens only to approve the leg's input, never calls the agent's rule sets, its
catalog's fee schedule or its price sources (those are updated only by the operation's leading calls), and every
allowance it gives (ERC-20's, and those the adapter lists) is used up by the end; only tradable assets
move, in the agent's direction, against cash or (both ways, priced) each other; cash never leaves for nothing; an
unpriced asset trades only against cash, all one way, never through an opaque venue; an operation's and a day's cash are
charged from what was measured, a fee always counting against the day (a sale's proceeds never hide it, and an
operation that moves no asset may pay none); an agent that may sell needs a rule bounding what its sales give away (unit limits, or a
slippage budget when all it sells is priced), and one with an opaque venue a slippage budget (over a window of an hour or more)
and no tradable unpriced asset, since a sale brings cash in, a fair-price collar judges only one operation and an
unpriced move leaves the outcome unpriced; the prices of what moves are fresh, the sequencer up and US
equities closed at the weekend (an asset the operation doesn't move is valued at its last price however old, so one
late feed doesn't stop the portfolio; one with no price at all still refuses); the operation's nonce key is the
agent's lane. The fee: at most one call, the operation's last, after a leg, exactly `cash.transfer(recipient, amount)`
in a batch that reverts on a failing call; the most per operation and the day count it, the rules judge the trade with
it added back (never "lost"), and it is within the schedule's `maxFee` and `MAX_FEE_BPS` (1%) of what was traded,
whatever the schedule says (`OverFee`). Smart Sessions' fallback action refuses a call whose calldata ends with the account's address (an ERC-2771
sender, to it): a venue whose calls do needs an explicit action in the session.

To add:

1. **A venue.** An adapter in `contracts/src/venues/` (its call library in `src/venues/calls/`, reading calldata as the
   venue's ABI decoder would, failing rather than reverting) with its tests in `test/unit/venues/` and
   `test/unit/venues/calls/`, a fork test of a real route (`test/fork/`), then a catalog listing it. `TradeGuard` doesn't
   change.
2. **A price source.** An `IPriceSource` (USD × 1e18 per whole token, when it was updated, whether its market is open),
   given as the stock's `price: { source }` in the deployment, which the catalog lists as `SOURCE`; reference prices
   read it (`readPrices`), and a closed market reads as paused. A source that needs signed reports needs its
   `PriceReports` adapter. The agent writes the reports its operation posts and is judged at the price the source then
   answers, so a source must refuse a report older than the one it holds, never read a price the operation can move
   (a pool's spot price, a short average), and, for a pull oracle, agree with a second source within a bound
   (`IPriceSource`'s NatSpec).
3. **A stock, or a chain.** A new catalog (`PaperDeploy` publishes paper's, which `contracts record` writes to
   `Sepolia.ts`; `Catalogs.addressOf` says where a catalog is). Agents move to it by their owner's change.
4. **A rule.** As [agents and rules](#agents-and-rules) says.
5. **A fee schedule.** An `IFeeSchedule` in `contracts/src/fees/` (a `view`, ownerless contract whose `recipient`
   refuses settings it doesn't read), its address in `script/config/Contracts.sol`, tests beside `BpsFee`'s, then a
   catalog listing it (`Deployment.fee`, `catalogInit`). The guard's ceiling holds whatever it answers.

### Automations

An automation is a trigger, conditions and an action, saved for you or an agent; its runs end as intents
(`packages/domain/src/automations/`, `apps/server/src/modules/automations/`). Triggers, conditions and actions are
catalogs like the policies'.

To add a trigger, condition or action:

1. **Domain.** A module in `packages/domain/src/automations/triggers/`, `conditions/` or `actions/` made with the
   catalog's `make` (`Trigger.make`, `Condition.make`, `Action.make`, on top of `Entry.make`): type, copy (title,
   summary, aliases and examples for the assistant), a config Schema, a `Field` hint per config field (units in
   `Entry.ts`), defaults, `check` against the agent it runs for, and `describe`. A trigger also says its `watcher`,
   `marketHours` and `asks` (and, if it watches stocks, its case in `triggerSymbols`, which indexes
   `automations.trigger_symbols` so a tick or a story reads only its stocks' automations); a condition its pure
   `evaluate` over `Facts` (`null` for one that needs a model, as
   `judgment`); an action its `plan` of legs (`null` when it trades nothing). Register it in `TRIGGERS`, `CONDITIONS`
   or `ACTIONS` (`Automation.ts`); the stored unions and the API's catalog follow.
2. **Runtime.** A trigger needs its watcher to produce it: schedule, price, portfolio or news in
   `apps/server/src/modules/automations/watchers/`, keeping its memory in `WatchState`; a new kind of watcher is wired
   in `roles/Control.ts` (and its service in `roles/Features.ts`). Schedules are claimed with `SKIP LOCKED` on every runner (`claimDue`), each started before its claim moves it on, portfolio automations are
   re-checked when the account's money moves (`PortfolioTriggers`, from the event log) and swept every 5 minutes, a run
   waits out its jitter (`jitterSeconds`, `AUTOMATION_JITTER_SECONDS`, which a cooldown allows as slack), one run of an
   automation goes at a time (`AUTOMATION_SLOT`) and at most 2 of a user's at once (`RUN_SLOTS`, on the platform's
   `Slots`). Outside the regular session a trigger that waits for the market (`waitsForMarket`) is left as it was, so
   it fires at the open. A run is skipped, before it counts against the day's runs, while automations are switched
   off, its agent is paused or can't trade, or its settings say no (`gate`, on the row as the run before left it). Conditions run in `AutomationRunner`, trades are planned by `Planner.ts` (`planLegs`); nothing
   else changes for a new condition or action.
3. **Tests.** The conformance tests (`packages/domain/test/unit/automations/Conformance.test.ts`) check every
   registered entry; add the entry's own table in `test/unit/automations/{triggers,conditions}/` (or
   `Planner.test.ts`) and, for a trigger, its watcher's test in `apps/server/test/integration/modules/automations/`.
4. **Web.** Nothing, when its `Field` hints say how to edit it: the generic editor and the automation sentences are
   built from the catalog. Add a dedicated editor only when a field's unit can't (as the `stopLossFloor` policy's price
   per stock).

### Plans, limits and switches

A user's entitlements are their plan version's (`free`, `plus` or `pro`: `FREE_PLAN`, `PLUS_PLAN`, `PRO_PLAN`,
versioned data in `packages/domain/src/plans/`, each entitlement's value per plan in `ENTITLEMENTS`; an assignment past
its `until` lapses to free, pausing nothing; what free keeps less of, chat retention and memories, follows the larger of
the plan in force and any that ended within `KEEP_GRACE_DAYS` (30, `Entitlements.keptLimitOf`), and the reminders say
when it goes) with their admins' overrides on top, resolved by `Entitlements` (`apps/server/src/modules/plans/`, cached 60 s in Valkey).
A flag is required where its feature starts (`requireFlag`: a plan without Telegram gets no link code). A count is
checked where its thing is made (`check`, inside the creating transaction with the user's row locked); a
meter is consumed atomically (`consume`: a `usage_events` row, a UUIDv5 of user, meter and fact, and its
`usage_counters` total, in one transaction or savepoint), so a replayed fact counts once and a refusal counts nothing.
Every refusal is `LimitReached`, written to the event log and worded with `limitSentence`. Safety (cancelling a
recovery, pausing or removing an agent, signing in, reading your own money) is never limited. Admins
(`modules/admin/`) are added from `src/bin/admin.ts`, enroll a passkey of their own from its invite link (one-time,
24 hours) and sign in with it, never a user's (`AdminPasskeys`; the command line's `session` stays for emergencies).
They change overrides, plans and switches with a reason, each in the user's audit log as `actor: admin`; support may
only look.

Where each limit is checked (`ENTITLEMENTS` in `packages/domain/src/plans/Entitlements.ts` lists them all, with the free
plan's values):

| Limit                       | Checked in                                                                                                                                                                                                  |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `agents.max`                | `AgentStore.create`, in its transaction                                                                                                                                                                     |
| `automations.maxActive`     | `Automations.create` and `resume`                                                                                                                                                                           |
| `automations.minInterval`   | `Automations.create` and `update` (`checkAtLeast` against the domain's `runInterval`); `AutomationRunner.fire` as the least cooldown (`gate`'s `leastCooldownMinutes`), never for an action that only sells |
| `automations.runsPerDay`    | `AutomationRunner.fire`: the run is recorded as skipped, with its reason as a typed skip; never an action that only sells (`isProtective`)                                                                  |
| `intents.agentPerDay`       | `Intents.create`, for agents' intents; a guard of 500 on every plan (`GUARDS`), never an automation's protective sale                                                                                       |
| `sessions.installsPerMonth` | `AgentRequests`: locks, changes and renewals when prepared, counted once sent; never removals or updates                                                                                                    |
| `exports.perMonth`          | `Exports.create`                                                                                                                                                                                            |
| `gas.sponsoredUsdPerMonth`  | `GasPolicy` ([Gas and sending](#gas-and-sending))                                                                                                                                                           |
| `assistant.usdPerDay`       | `Budgets`: the day's ceiling (Free's whole budget), with `assistant.usdPerMonth` the month's; `isSpent` at either                                                                                           |
| `memory.maxItems`           | `Memories`: the oldest, least used are dropped (`keptLimitOf`, so a lapsed plan's count holds through the grace)                                                                                            |
| `channels.telegram`         | `ChannelLinks`: a plan without it gets no link code                                                                                                                                                         |
| `history.chatRetentionDays` | `History`: older chats are deleted (`keptLimitOf`, as `memory.maxItems`)                                                                                                                                    |

Your own trades are never metered. A refusal reaches the person as one notice wherever it was refused
(`LimitNotice`, worded in `apps/web/src/lib/limitWords.ts`), and a trade it stops is a `Limited` decision, never a
failure. `GET /api/plan` serves the plan page: what the plan includes, the usage of each meter and the overrides in
force.

**Paying for a plan** (`modules/billing/`, `packages/domain/src/billing/`): prepaid in USDC from the account to the
treasury Safe (the deployment's fee recipient), a month or a year (`PRICES`), with one Face ID and sponsored gas; no
automatic renewal and no trial. `Payments.checkout` prices it with the domain's `termOf` (a new plan from now; the same
plan again after the current one; a larger plan from now with the unused share of the smaller one credited; a smaller
one after the larger ends) and prepares the transfer, idempotent by request id; `confirm` sends it, and its receipt
decides: exactly its amount reached the treasury, so it is paid (`billing_payments`) and its plan assigned
(`user_plans`, source `billing`, from its start to its end, an assignment that hasn't started waiting), with `PlanPaid`
and an audit entry; otherwise it failed and nothing changed. `Reminders` tell the last paid plan's end a week and a day
before, and once it has ended (`planEnding`, `planEnded`, `plan_lapsed`); a lapsed plan is free, deleting and pausing
nothing. Admins give a plan until a date with a reason. The assistant runs on the plan's model (`assistant.model`: Haiku on Free, Sonnet on Plus and Pro); on Plus and Pro a person
may pick the small one (Quick) for a message, in the composer (the run's `forwardedProps.model`), or as their default
(`users.assistant_model`, `POST /api/account/assistant-model`), and `turnModel` never gives Free more than its plan's.
Its side tasks (titles, memory notes, summaries, judgments) always run on the small one. Guards (`GUARDS`) are limits
the same on every plan, against abuse rather than offered: enforced like any other, shown to admins, left out of the
plan page, the pricing page and its comparison.

**Exports** (`modules/exports/`): `Exports.create` is idempotent by request id, counts `exports.perMonth`, builds trades,
transfers, realised profit for a tax year or the audit log as CSV or JSON, writes it to object storage and links it
signed for 7 days. **History** (`modules/history/`) keeps each log to its retention (`RETENTION_MONTHS`) and archives
the months it drops to object storage.

**Switches** (`platform/switches/Switches.ts`, `plans/Switches.ts` in the domain): an admin turns off `trading` (all
stocks, or some), `sponsorship`, `automations`, `assistant` or `telegram`, with a reason, audited as `actor: admin`.
Work calls `Switches.require(name, stocks?)` where it begins and fails with `Paused`; the state is in Postgres, read
through Valkey for 5 seconds. It guards sponsored gas (`GasPolicy`: agents' trades fall back to your gas setting),
automation runs (skipped with `Switched`), linking Telegram, trading (`AgentExecutor.decide` decides an agent's or
automation's intent `Switched`, so it ends `blocked`; `Trades.prepare` and `route` refuse your own with `Paused`; a
switch leg names both its stocks) and new assistant turns (`Assistant.run`: `Paused`, nothing stored). Safety actions
and withdrawals never check one. Each change writes `SwitchChanged`, bluechip's own event (no user). Switches are
global: a test that turns them runs its server on `ownSwitches` (`Switches.layerTest`, in memory). `GET /api/system/status` serves every banner: what is off, with its reason, and
whether the bundler is healthy (`Bundlers.healthy`); the app frame shows them on every signed-in page (`switchWords.ts`).

To add a limit: its entitlement in `ENTITLEMENTS` (and a meter in `METERS` if it counts), then `check` or `consume` at
the one place its thing begins, and its case in `test/e2e/` or the service's integration tests.

### Names

An account may claim a name under `bchip.eth` (`alice.bchip.eth`): an offchain ENS name in Namespace's registry
(`apps/server/src/modules/names/`, `packages/domain/src/names/`), production's on Ethereum and paper's on Sepolia
(`ENS_NETWORK`, `NAMESPACE_API_KEY`; without a key, names live in memory). Namespace is the only store: bluechip keeps
nothing about names in Postgres, and finds a user's name by its `owner`, the account (`NameRegistry.ownedBy`). A name
carries the account's address on Ethereum and Base (Namespace's coin `8453`; Base Sepolia isn't offered yet) and
bluechip's records (`NameRecords`). A handle is normalised by ENSIP-15 (`checkHandle` in `packages/chain/src/ens/`, viem's
`normalize`), then must keep `handleProblem`: 3 to 63 characters, one label, and not reserved (`isReserved` over
`names/reserved/`: tickers, companies, crypto, public figures, bluechip's own words, a brand with an affix, a staff
word anywhere). Namespace's create replaces a name that exists, so `Names.claim` holds an advisory lock on the handle
while it checks and writes. A name changes at most once in 30 days, and one replaced or released is deleted from
Namespace, records and all, so anyone may claim it again. An agent's name is a label with a dot under
`bchip.eth` (`momentum.alice`), since a key for `bchip.eth` may not write under `alice.bchip.eth`. An account shows as its name on Base
(its ENSIP-19 primary name) through one sponsored owner operation calling `setName` on ENS's `L2ReverseRegistrar`
(`PrimaryNames`, `Deployment.reverseRegistrar`); whether it shows is read from ENS, never stored, and it's offered only
where names carry the account's Base address (production; paper waits for Namespace to take Base Sepolia). Money goes to a
name through `EnsNames` (`modules/names/`, over the `EnsLookup` port: ENS through viem with `ENS_RPC_URL`, else
bluechip's own registry): `resolve` picks the address with the domain's `chooseRecipient` (Base's, a bluechip name's
Ethereum address, ENSIP-19's default, or Ethereum's only, which the person must acknowledge), and a withdrawal to a
name is resolved by the server itself when it's prepared, so the address signed is the one found then. Counterparties
are shown by their primary name on Base (`namesOf`, `POST /api/names/lookup`), cached in Valkey, never stored. Every agent of
an account with a name gets one at its lock (`AgentNames`, kept by the `agent-names` consumer from the agent's events
and the account's name changing; turned off or on with `POST /api/names/agents/:id`, and a name turned off stays off):
its records (`AgentRecords`) hold its account, session key, permission id, guard and rules engine, and the
configuration and terms read from Base for its session, so anyone can check them (`checkAgent`: `TradeGuard.configOf`
under Smart Sessions' config id, then `AgentConfigs.termsOf`), as its public profile does (`GET
/api/public/agents/:label`, the web's `/agent/:label`). Art is drawn from a seed, an account's address or with an
agent's lane (`accountArtSeed`, `agentArtSeed` in `packages/domain/src/art/`): the app's butterflies, and the PNG and
SVG the server serves at `/art/butterfly/<seed>` and `/art/header/<seed>` (`ArtRoutes`, rendered with resvg) for the
names' `avatar` and `header` records. A named agent is public by default (`bluechip.public` on its name; `POST
/api/names/agents/:id/public` turns it off): its name carries its rules in words and a link to its spec (`GET
/api/public/agents/:label/spec`), served only when the spec hashes to the terms its name holds (`specTerms` in
`packages/chain/src/policies/Terms.ts`, the same hash as `AgentConfigs.termsOf`). Anyone may copy a public bluechip
agent by name (`POST /api/names/agents/copy`, the assistant's `copyAgent`): its spec checked against Base and fitted
to the copier's venues (`copyFit`), then locked as the copier's own agent (`agents.create` with `copiedFrom`,
`AgentCopied`). A public agent may be listed on ERC-8004's Identity Registry (`Erc8004Listings`, opt-in;
`Deployment.erc8004`, Base's and Base Sepolia's registries, none on the devnet): `register(uri)` from the account,
in its lock's operation (`listOnErc8004`) or on its own, at a registration URI fixed by its art seed
(`registrationUriOf`, served by `GET /api/public/erc8004/:seed`, built from the name and the chain); its id is found
in the `Registered` log and kept on its name (`bluechip.erc8004`) with ENSIP-25's record
(`agent-registration[<ERC-7930 registry>][<id>]`, only while public). A token can't be burnt: a private, removed or
expired agent's file says it's inactive. Every listing is kept in `erc8004_listings` (from `AgentListed`, by the
`erc8004-listings` consumer), which `/.well-known/agent-registration.json` serves for ERC-8004's endpoint domain check:
the web's Caddy proxies that path, since agents' web endpoints are their profiles on the site. Its feedback is read from the Reputation Registry for its profile. An
account may make a public profile (`AccountProfiles`, `/u/<handle>`, off by default): records on its name
(`bluechip.profile`, a bio in `description` checked by `bioProblem`, `bluechip.allocation` to show what it holds in
whole percents with `allocationOf`, never dollars), read by anyone (`GET /api/public/profiles/:handle`, cached a
minute) with its public agents; admins clear a bio or delete a name with a reason (`POST /api/admin/users/:id/name`).
Link previews for `/u/*` and `/agent/*` come from the server (`ShareRoutes`: `/share/u/<handle>`,
`/share/agent/<label>`, the cards `/og/u/<handle>.png` and `/og/agent/<label>.png`, drawn in Inter from
`apps/server/assets/fonts/`), where the web's Caddy sends link-unfurling bots.

### Notifications

Features never send messages. They say what happened: an event in the event log, in the transaction of the change
it tells. The `notifications` consumer (`EventNotifications.ts`, in `notify`) turns each event worth telling into its
draft, from the event and the record it names (at least once; a draft that can't be made is logged and skipped, never
holding up the events behind it, and an account that's gone gets none). Only what time makes (`Reminders.ts`) calls
`Notifications.add` itself. `Notifications` stores it in your center once (`dedupe_key`), publishes
`NotificationAdded`, and starts a `DeliverNotification` workflow per channel its rule picks (quiet hours wait on a
durable clock; a platform that says try again is retried). Domain in `packages/domain/src/notifications/` and
`channels/`, server in `apps/server/src/modules/notifications/`, `push/` and `channels/`.

To add a notification kind:

1. **Domain.** Add it to `NotificationKind` (`Notification.ts`) and `KINDS` (`Kinds.ts`): group, label, description,
   severity (`security` locks it on every channel), the channels it may use and its defaults. Write its draft in
   `Drafts.ts` (account safety in `SecurityDrafts.ts`), a pure function of what happened with a `dedupeKey`, tested
   with a table in `test/unit/notifications/`. A kind that offers an action where it lands (Pause all, Cancel
   recovery) says so in `actionsOf` (`Actions.ts`): the bell and Telegram show its buttons.
2. **Server.** Make it from its event in `EventNotifications.ts` (its type in `TYPES`, its case in `draftOf`; a new
   fact is a new event in the catalog first), or from time in `Reminders.ts`. Never call a notifier.
3. **Web.** Nothing: the settings page and the bell are built from the catalog.

To add a notifier (a channel):

1. **Domain.** Add it to `Channel` and to the kinds that may use it (`KINDS`), and its words if a notification reads
   differently there (as `chatNotification` in `channels/ChatCards.ts`).
2. **Server.** A service with `send(userId, notification)` answering `sent` or `skipped` (nowhere to send it), failing
   `NotifierError` (`retryable` when trying later can work); add its case to `Notifiers.ts` and its channel to
   `notification_deliveries.channel` (drizzle-kit migration). Test it at the platform's edge with an in-process
   `HttpClient` (as `PushServiceTest`).
3. **Web.** A column in the settings page follows `CHANNEL_LABELS`; a card for opting in, if it needs one.

To add a chat platform (Slack, Discord):

1. **Domain.** Add it to `Platform` (`channels/Channel.ts`) and as a channel (above).
2. **Server.** Its `effect/chat` adapter (`@effect/chat-<platform>`) registered in the chat router beside Telegram's
   in `modules/channels/<platform>/`, with its transport (webhook route or socket, one consumer) wired in `roles/Api.ts` (`ChatLive`).
   `ChatBot`, `BotHandlers` (the `AnswerChatMessage` workflow, `BotInteractions`) and `ChatNotifier` are
   platform-free: linking, the assistant (`surface` is the platform; tools keep their risk levels: configure cards
   confirm with buttons, sign cards link into the app, nothing is signed in a chat; a turn sends only its answer
   after the last tool call, then the cards that need the user, in Markdown with names escaped by `escapeMarkdown`),
   commands and notifications work as they are. Add the platform to `Surface` (`assistant/Conversation.ts`).
3. **Tests.** Conversations on `ChatTest` with the platform's capabilities (as `TelegramTest` in `TestServer.ts`,
   through `TestTelegram`), and the transport against an in-process API (as `BotApiTest`). Tests never reach the
   platform; a live probe goes in `research/scratchpad/` and is deleted after.

### Feedback

What went wrong, was confusing or missing, or went well reaches bluechip's team as feedback
(`packages/domain/src/feedback/`, `apps/server/src/modules/feedback/`, `FeedbackInbox`), stored once with what it was
about (a conversation and answer, a trade, an agent, a tool call), where it was seen and what bluechip knew (the
release, the trace, the PostHog replay session, the model, the failure):

- **Users**: `POST /api/feedback` from the app (Feedback in the sidebar and ⌘K, thumbs under every answer, the
  dialog in `features/feedback/`, opened through `feedbackDialogAtom`) and `/feedback` in Telegram; a request id makes a
  repeat the same feedback.
- **The assistant**: its `reportProblem` tool, when a tool fails, answers wrongly or can't do what was asked; a report
  written after untrusted text says so.
- **bluechip itself**: a tool call that fails with anything but its own `ToolProblem` (parameters that don't decode, a
  defect) and a turn the model can't finish, once an hour each (`Assistant`).

Each source is capped per account a day (50 from a user, 10 from the assistant, 20 of bluechip's own), and writes
`FeedbackGiven`, `bluechip.feedback` and `feedback_given`. Admins and support read it in the console's Feedback page
(`GET /api/admin/feedback`); only admins move it on. A new place to ask for feedback opens the same dialog with what
it is about; never a form of its own.

### Telemetry (Axiom)

Telemetry leaves the server only when `DEPLOYMENT_ENVIRONMENT` is `paper` or `production` and the Axiom settings are
set (`TelemetryConfig`); in development and tests nothing is exported. `TelemetryLive`
(`apps/server/src/platform/telemetry/`) exports traces, logs (beside the console's) and metrics over OTLP to their
Axiom datasets, flushed on shutdown. Every log line leaves redacted (`config/Redaction.ts`: addresses, URLs' paths and
queries, where RPC keys sit, and bearer tokens).

Spans go through `BluechipTracer`: fast `BEGIN`/`COMMIT` and statements under 2 ms are dropped (their parent counts
them in `db.statements` and `db.time_ms`), kept statements are named `select intents`, a `GET` is sampled at
`TRACE_SAMPLE_READS` unless the browser's `traceparent` decides, and a tick in `TICKS` that sets `bluechip.idle` is
dropped whole. Server spans are named by route (`POST /api/trades/:id/confirm`); `isUntraced` routes (`/health`,
`/api/version`, `/api/events`, `/api/rpc`, `/api/sync/*`) make no spans at all. Chain calls are `chain.<operation>`
spans (`ChainClient.use`), bundler calls `bundler.<rpc method>` (`callBundler` in
`packages/chain/src/ChainTelemetry.ts`).

- **A span attribute**: `Effect.annotateCurrentSpan({ "intent.id": … })` where the value is known, from the names in
  use (`user.id`, `agent.id`, `intent.id`, `intent.source`, `batch.id`, `automation.id`, `conversation.id`,
  `trade.id`, `stock.symbol`, `trade.side`, `user_op.hash`). Every name is a column in Axiom (256 per dataset): reuse
  one before adding one. Never amounts of money you can't show, addresses, keys, prompts or message text.
- **A metric**: add it to the catalogue in `packages/domain/src/analytics/Metrics.ts` (name, kind, UCUM unit,
  attributes; the Axiom dashboards read it), declare it in `apps/server/src/platform/telemetry/Metrics.ts` with the
  same name and attributes (the conformance test compares them), and record it where the fact is known with `count`
  or `record`, after the change commits. Attributes stay low cardinality: never an id. Gauges that need a query go in
  `TelemetryGauges` (every minute, or hourly).
- **The web app's telemetry** goes through the server, never traced or logged per request: `POST /api/sync/{t,l,m}`
  (traces, logs, metrics; neutral paths, since ad blockers drop ones that look like telemetry) takes OTLP (JSON or
  protobuf, gzip or not, 1 MiB, at most 4 MiB unzipped) from a signed-in session (the browser sends its cookie), stamps `deployment.environment` and `network` on resources without them and forwards
  it with the server's ingest token (`204` when Axiom is off, `429` past its rate per address). posthog-js sends to
  PostHog's reverse proxy on our own domain (`VITE_POSTHOG_HOST`), not through the server. The web app sends
  `x-bluechip-replay-session` (its PostHog replay session), which lands on the request span as `posthog.session_id`.

### Product analytics (PostHog)

The server tells PostHog the facts it owns through `Analytics` (`apps/server/src/modules/analytics/`): batched to
`/batch/` every 5 s or 100 events, retried, dropped with a warning after 3 tries, flushed on shutdown; only on paper
and production with `POSTHOG_PROJECT_API_KEY` (`layerNoop` elsewhere; tests read `AnalyticsTest`). Paper and production
share one PostHog project, as they share Axiom's datasets: the same key and settings (replays mask all text on both),
told apart by each event's `environment`; `node scripts/bin.ts posthog apply` makes its dashboards once per
deployment, each filtered to its `environment` and tagged `paper` or `production` (titles stay plain; the project opens
on paper's Growth). Every event carries
`network`, `environment`, `app_version` and the `trace_id`. LLM analytics (`$ai_generation` from `Budgets.record`,
`$ai_span` per tool call and `$ai_trace` per turn in `Assistant`, `$ai_embedding` in `RecallIndex`) carries no prompt
or answer unless `LLM_ANALYTICS_CAPTURE_TEXT` is on.

- **An event**: add it to the catalogue (`packages/domain/src/analytics/ServerEvents.ts` or `WebEvents.ts`; the
  conformance test refuses forbidden property names: no addresses, names, balances, keys or text; exact dollars only
  on server money events). The server captures it with `analytics.capture(userId, event, { id, at })` in the service
  that owns the fact, **after** its transaction commits (where its metric is counted), never inside one. `id` is the
  fact's own id (a trade, an intent and its status, a run): the event's uuid is a UUIDv5 of it and the name, and `at`
  the fact's time, so a replayed step is one event in PostHog. Person properties go in `set` / `setOnce`
  (`PersonProperties` in `packages/domain/src/analytics/Person.ts`); `identify` sets them with no event. Add its case
  to the flow's test in `apps/server/test/e2e/analytics/`. The web sends its own events with `track`
  (`lib/analytics.ts`).

## Tests

Tests live in each package's `test/` folder and use `@effect/vitest` (`it.effect`, `assert`), never `vitest`
directly. `packages/ui` tests run in real Chromium (Vitest browser mode, `vitest-browser-react`) and import the package
by name (`@bluechip/ui/components/button`). Write the tests a behaviour needs: the documented contract, its failure
cases and regressions; leave what the type checker proves to `typetest/`. The landmines testing rules are enforced: no
test doubles (use real implementations, test layers, MSW for the network), no fixed sleeps (`TestClock`, or await a
signal), no polling races, and no retries. Timeouts stay at Vitest's default except the devnet-backed projects
(devnet, chain, server), which run as their own group with 15 s per test (60 s on CI, whose runners take about three
times as long).

### Test layout

Every package's `test/` folder is split by tier; each tier mirrors `src/`:

| Folder              | Holds                                            | Runs against                        |
| ------------------- | ------------------------------------------------ | ----------------------------------- |
| `test/unit/`        | Pure functions and domain logic                  | Nothing: no IO                      |
| `test/integration/` | One service (or chain flow), real dependencies   | Postgres, the devnet                |
| `test/e2e/`         | The HTTP API through the typed client            | A test server, the devnet, Postgres |
| `test/fixtures/`    | Known values, builders (specs, legs, amounts)    | –                                   |
| `test/utils/`       | Test layers, harness (`TestServer`, `TestUsers`) | –                                   |
| `test/setup/`       | Vitest `globalSetup` files                       | –                                   |

Two folders sit beside the tiers where a project needs them: `test-fork/` (`packages/chain`: Base's facts and
bluechip's chain flows on forks of Base, only with `pnpm test:fork`) and `test-load/` (`apps/server`: queries at scale, only with `pnpm test:load`). `apps/uikit` has
no tests of its own: a component's behaviour is tested in `packages/ui`.

The e2e tier's test server is `TestServer` (`test/utils/`): the whole API on `NodeHttpServer.layerTest`, over the
test stores, the worker's devnet and an engine runner of the file's own, with `TestUsers` for signed-in users and
admins, each with a typed client. The edges of the platform are tested with in-process layers (`TestHttp`, an
`HttpClient` answering recorded fixtures: `TestAggregators` for Kyber and 0x, `TestAlpaca`, `RecordedModel` for the
assistant), never the network.

`apps/web` (project `web`) has a unit tier: `test/unit/` mirrors `src/` (`features/<feature>/model/`, `lib/`) and runs
in Node with the viewer's time zone set to UTC; its fixtures (agents, intents, messages) are in `test/fixtures/`. Hooks
and components that need a DOM get an integration tier in Vitest browser mode, like `packages/ui`, only where a unit
test of their model can't prove the behaviour.

Tests are Effect code, like the code they test:

- `it.effect` and `layer(...)` from `@effect/vitest`; `TestClock` for time; `layer(..., { excludeTestServices: true })`
  only where real time matters (and say why).
- API tests call the typed client (`HttpApiClient` against the test server, a client per user with its own cookie
  ref): typed payloads, typed successes, typed errors through `Effect.flip`. Never raw `fetch`, JSON strings, `any`,
  or hand-built requests.
- No helper functions at the top of a test file. A table of examples (`it.each`) belongs to its test; builders used by
  several files go to `fixtures/`, harness pieces to `utils/` as services or layers.

### Writing tests

Every test guards one intended behaviour: it fails on a regression of that behaviour and on nothing else.

- **Fastest level that proves it.** Pure function, then service, then API or component, then browser. A decision (a
  branch, a calculation, a parse) is a pure function with a domain name, tested directly with a table of examples;
  services, handlers and chain flows keep one test per outcome, not per case of a decision.
- **One example per test**, differing from its neighbours in one visible way that the name says. `describe` is the
  function, service or route (`describe("POST /api/trades")`, then the method); each `it` names the example
  (`"a buy over the daily budget"`, `"409: a confirm replayed"`). Reading only the names lists what is covered.
- **Input, call, output.** Write the input and the expected value out as literals in the test, call once, and compare
  the whole value (`assert.deepStrictEqual(result, expected)`), one assertion per thing checked: what came back, then
  each effect. Never derive the expected value with the code's own logic. A value the test can't know (an id, a hash,
  a time) is matched by its shape (a pattern), never by "any".
- **Cover every case** of each public function: every branch, each bound just inside, on and just outside, empty and
  full input, every failure the caller can see, repeats (the same call twice), and every setting it reads.
- **Isolated data.** Each test makes its own records (a new user, account or id) and reads back only those, so the
  suite passes shuffled, alone and in parallel. Arrange through the front door: the API's routes, the service's
  methods, the devnet's controls; never by reaching into private state. Test servers on every worker share the
  database, so none runs a schedule or watcher over everyone's rows (`SCHEDULES_ENABLED=false`): a test runs the sweep
  for its own user (`runDue(now, { userId })`, `check({ userId })`). A worker's chain is shared by the files it runs
  in turn: arrange the prices and pools a test reads (`setPrice`, `movePool`) rather than assume them.
- **No doubles of our own code.** Real implementations inside the process; at the edge, test layers and MSW (or the
  devnet for the chain). Assert state and results, not which internals were called.
- **Prune** a test that guards nothing: one that asserts removed code stays gone, what the type checker or a library
  already guarantees, a mock's own answer, private state or call order, or anything another test already proves (keep
  the faster one). Delete production code that only existed for a pruned test.
- **A bug found while testing** is not fixed in a refactor: pin today's behaviour in a test, add the right behaviour
  next to it as `it.skip("… (bug: …)")`, and report it.
- **Budgets:** about 5 ms for a pure function, 50 ms for a database or devnet round trip, 100 ms for an API request;
  one-time setup (migrations, starting the devnet) goes in `globalSetup` or `beforeAll`, never in each test.

### Chain and browser suites

Chain tests run on the devnet (`packages/devnet`): a local Base with every contract bluechip uses at its real address,
one Anvil and Alto per Vitest worker, started from a captured state file, so they need no fork, no RPC and no Docker.
Only `pnpm test:fork` (not part of `pnpm check`, several minutes) reads the real chain. `devnet fork` forks Base at
`FORK_BLOCK` (`packages/devnet/src/Devnet.ts`, a weekday while markets traded) through `.env.local`'s
`BASE_FORK_RPC_URL`, deploys bluechip's contracts with mainnet's `Deploy.s.sol` and Base's catalog with
`PublishCatalog.s.sol`, writes that state (`.data/fork/state.json`) and runs Vitest's `fork` project: each file of
`packages/chain/test-fork/` on a fork of its own (`DevnetTest.layerFork`: Base's deployment, fees to the treasury, the
clocks kept at the block's time so Chainlink's prices are live; `DevnetClock` moves it on), one file at a time. They
check the facts the devnet copies (every pool, feed and venue) and run every flow on Base's own contracts: accounts and
owners, your trades, agents (pools, paths, KyberSwap's route recorded at the block in `test-fork/fixtures/`, lanes,
switches, waves, refusals), changes, renewals and removals, recovery, gas paid in ETH and through Circle's paymaster,
withdrawals and plan payments. Stand-ins, settable feeds and stock minting are the devnet's alone: a fork test buys its
stocks. Moving `FORK_BLOCK` means recording the Kyber route again. Then Foundry's fork tests (`contracts test --fork`).

The browser suite (`apps/e2e`, `pnpm test:e2e`, Playwright, not part of `pnpm check`: it takes several minutes) drives
the web app in Chromium against the real server on fixed market data and the assistant's recorded model, on its own
database (`bluechip_e2e`, recreated each run), its own devnet and its own ports (web 13000, server 18080, Anvil 18545,
Alto 14337), with a virtual WebAuthn authenticator for every Face ID step; it needs Docker's Postgres, Valkey and storage. Run it
before pushing a change to a screen, a flow or the API the web app calls, and add a test for every new page, action or
card (coverage table in `apps/e2e/README.md`).

## Deploy

Paper and production run on Dokploy from `deploy/compose.yaml` (step by step in `deploy/README.md`; Google Cloud and AWS in `deploy/gcp.md` and `deploy/aws.md`, every setting in `deploy/.env.example`), each service on
its own domain, on Postgres with pgvector:

| Service  | Image                                  | Production             | Paper                        |
| -------- | -------------------------------------- | ---------------------- | ---------------------------- |
| `web`    | `apps/web/Dockerfile`: static, Caddy   | `bluechip.markets`     | `paper.bluechip.markets`     |
| `server` | `apps/server/Dockerfile`: Node         | `api.bluechip.markets` | `paper-api.bluechip.markets` |
| `uikit`  | `apps/uikit/Dockerfile`: static, Caddy | the kit's own domain   | –                            |

`web` is the static build behind Caddy (`VITE_*` are build args); `uikit` the component kit's, with no settings;
`server` is Node running the sources in the
workspace's layout, migrations then the server: one or two copies of `ROLE=all` to start, beside PgBouncer, Valkey and
an S3-compatible bucket (Cloudflare R2; SeaweedFS locally), splitting into roles by configuration later (a service per
`ROLE`, each with its replica count; `deploy/compose.yaml` and the deploy guide). Each runner registers its own
address (`RUNNER_HOST`, else its container's IPv4 in production), never a shared service name. Every request body is
capped at 256 KiB (`platform/http/BodyLimit.ts`); the client's address is the `X-Forwarded-For` entry
`TRUSTED_PROXY_HOPS` from the end (1 behind Traefik). In production the server requires `NETWORK`, checks the node's
chain id against it, refuses to run as the migration user, and serves no OpenAPI docs.

- **Settings.** Each deployment's are one git-ignored file, server runtime variables and web build args together, as
  Dokploy's Environment tab takes them: `deploy/.env.paper`, `deploy/.env.production`
  (`DATABASE_URL` there is a placeholder for the database's internal URL). The workstation's commands read the same
  files (`contracts deploy`, `axiom apply`, `posthog apply`, the web's `--mode paper` and production builds).
- **Origins.** Caddy (`apps/web/Caddyfile`) proxies nothing but link-unfurling bots' requests for profiles (to the
  server's `/share/*`). The browser calls the server's domain (`VITE_API_URL`,
  `apps/web/src/lib/api/origin.ts`) with credentials; the server allows CORS and writes from `PUBLIC_ORIGIN` only
  (`platform/http/Cors.ts`, `OriginCheck.ts`), and Telegram's webhook goes to `API_ORIGIN`. Development, the browser
  suite and preview mode leave `VITE_API_URL` empty: the server's paths stay on the page's origin through Vite's
  proxy.
- **Images** build from the repository root (`docker build -f apps/server/Dockerfile .`); `.dockerignore` keeps env
  files, tests and local state out. A new workspace member adds its
  `package.json` line to every Dockerfile (web, server, uikit).
- **Base's contracts** (v0) are deployed and verified at the addresses `Deployed.ts` predicts, recorded in
  `contracts/deployments/8453.json`, the catalog published (`contracts deploy --network base --broadcast`, signed with
  paper's operator key; CREATE2 makes the addresses whoever sends). On Base, 0x is listed in the catalog but not offered
  (`OFFERED_AGGREGATORS`) or quoted (`ZEROEX_API_KEY` empty).

## Repository scripts, tooling and dependencies

### Scripts

Every repository script is a command of the Effect CLI in `scripts/`: `scripts/commands/<name>.ts`, registered in
`scripts/cli.ts` and run as `node scripts/bin.ts <name>` (root `package.json` scripts call it). No JavaScript under
`scripts/`: `pnpm lint` fails on `.js`/`.mjs`/`.cjs` files there, and on imports that point the wrong way in
`apps/web/src` and `apps/server/src` (`scripts/lint/ImportDirections.ts`).

- Keep commands thin: flags and wiring in the command, logic in exported functions tested in `scripts/test/unit/` or,
  with real temporary folders (`FileSystem.makeTempDirectoryScoped`), `scripts/test/integration/`.
- Fail with the CLI's errors (`CheckFailed` for problems found, `ToolFailed` for a tool that failed); `scripts/bin.ts`
  reports them and sets the exit code. Run other tools through the `Tools` service.
- Config files (`vitest.config.ts`, `commitlint.config.ts`) are plain TypeScript: their tools load them.

### Tooling

Configuration lives at the root: `dprint.json`, `.oxlintrc.json`, `tsconfig.base.json` (compiler options and the
Effect language service), `tsconfig.packages.json` and `tsconfig.tests.json` (project references),
`vitest.config.ts`, `lefthook.yml`, `commitlint.config.ts`.

- TypeScript is TypeScript 7 (tsgo), patched with the Effect language service by `pnpm install`
  (`effect-tsgo patch`), so `pnpm typecheck` reports Effect diagnostics. Fix what they flag; silence one only when the
  flagged pattern is the point, for the next line only (`// @effect-diagnostics-next-line <rule>:off`).
- oxlint runs Effect's own rules (`@effect-kit/oxc`): import modules (`effect/Effect`), not barrels; relative imports
  end in `.ts`; `Array<T>`, not `T[]`. Never disable a rule file-wide.
- Packages export their source during development (`"./*": "./src/*.ts"`) and their build when published
  (`publishConfig.exports` → `dist`), so tests and type checks never need a build. Builds are `tsc -b` plus Babel's
  pure-call annotations, so bundlers tree-shake them like Effect.

### Dependencies

- Root and development dependencies are exact versions; published packages declare ranges (`^4.1.5`) for
  `dependencies` and `peerDependencies`. `effect` is a peer of every library.
- The pnpm catalog holds versions more than one package.json uses.
- New releases must be a day old before they install (`minimumReleaseAge`), except `effect`, `@effect/*` and
  `@effect-kit/*`. Dependency install scripts are denied unless listed in `allowBuilds`.

## Commits and pull requests

Conventional Commits with kebab-case scopes (`feat(core): add retries`); commitlint checks commits and the `PR title`
workflow checks PR titles, because PRs are squash-merged.

## Subagents

Pick a subagent's model by how hard the task is. Easy or mechanical work (moving or splitting files, renames, applying
a known pattern, formatting, simple lookups) goes to a fresh subagent on Sonnet with a complete brief: the files, the
pattern, how to verify, what to report. Use Opus subagents only for work that needs hard thinking (architecture,
tricky debugging, security review, new design). Forks run on the parent's model, so don't fork easy tasks.

## Skills

Installed globally (`npx skills add envoy1084/skills`); repository-specific skills go in `.agents/skills/`.

| Skill                 | Load it when                                               |
| --------------------- | ---------------------------------------------------------- |
| `effect-conventions`  | Writing, reviewing, documenting or testing any Effect code |
| `package-development` | Adding, renaming or publishing a workspace package         |
| `dependencies`        | Adding, upgrading or removing a dependency                 |
| `changesets`          | A change affects a published package                       |

## Learning Effect

Before writing Effect code, read `node_modules/effect/AGENTS.md` completely and follow its links when needed. For
anything it does not cover, search `node_modules/effect/src`. Never rely on Effect v3 knowledge.
