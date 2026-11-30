// The server's settings in tests: its own database (created with the Postgres volume), so tests never leave
// accounts in development data.
import { Devnet } from "@bluechip/devnet/Devnet"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { createECDH, randomBytes } from "node:crypto"

// A VAPID key pair for this run, made the way `node scripts/bin.ts vapid` makes one.
const vapid = createECDH("prime256v1")
vapid.generateKeys()

/** The test database, directly: migrations, and what must hold a session (the engine). */
export const testDatabaseUrl = "postgres://bluechip:bluechip@localhost:5432/bluechip_test"

/** The test database through PgBouncer in transaction mode, as the app reaches it. */
export const testPooledDatabaseUrl = "postgres://bluechip:bluechip@localhost:6432/bluechip_test"

/** The engine's test database. */
export const testEngineDatabaseUrl = "postgres://bluechip:bluechip@localhost:5432/bluechip_engine_test"

/** Valkey's database 1: development uses 0. */
export const testValkeyUrl = "redis://localhost:6379/1"

/** Docker Compose's S3-compatible store and the tests' bucket (`docker/s3.json`'s development credentials). */
export const testStorage = {
  endpoint: "http://localhost:9000",
  bucket: "bluechip-test",
  accessKeyId: "bluechip",
  secretAccessKey: "bluechip-dev-secret"
} as const

/** The web app's origin: passkeys are made for it, and the server refuses unsafe requests from any other. */
export const origin = "http://localhost:3000"

/**
 * The server's config on this worker's devnet: the test database, a fresh agent-key secret, the devnet's node (what
 * the RPC proxy forwards to) and bundler, a
 * VAPID key pair, the Telegram bot's handle (no token: Telegram is `ChatTest` in tests), and every schedule and
 * watcher that sweeps everyone's rows off (`SCHEDULES_ENABLED`): servers on other workers share the database, so
 * tests run each sweep for their own user.
 */
export const TestConfig = Layer.unwrap(Effect.gen(function*() {
  const devnet = yield* Devnet
  return ConfigProvider.layer(ConfigProvider.fromEnvRecord({
    DATABASE_URL: testPooledDatabaseUrl,
    ENGINE_DATABASE_URL: testEngineDatabaseUrl,
    VALKEY_URL: testValkeyUrl,
    STORAGE_ENDPOINT: testStorage.endpoint,
    STORAGE_BUCKET: testStorage.bucket,
    STORAGE_ACCESS_KEY_ID: testStorage.accessKeyId,
    STORAGE_SECRET_ACCESS_KEY: testStorage.secretAccessKey,
    PUBLIC_ORIGIN: origin,
    RP_ID: "localhost",
    AGENT_KEY_ENCRYPTION_KEY: randomBytes(32).toString("base64"),
    AUDIT_IP_SALT: randomBytes(16).toString("base64"),
    BUNDLER_URL: devnet.bundlerUrl,
    BASE_RPC_URL: devnet.rpcUrl,
    VAPID_PUBLIC_KEY: vapid.getPublicKey().toString("base64url"),
    VAPID_PRIVATE_KEY: vapid.getPrivateKey().toString("base64url"),
    VAPID_SUBJECT: "mailto:tests@bluechip.test",
    TELEGRAM_BOT_USERNAME: "bluechip_test_bot",
    SCHEDULES_ENABLED: "false",
    // The devnet mines a block per transaction and no more: a fact is written from its own block.
    CONFIRMATIONS: "0",
    // Test servers don't run the chain watch (a control singleton over everyone's accounts).
    CHAIN_WATCH_ENABLED: "false",
    // Runs go when they're due: tests don't wait out the open's spread.
    AUTOMATION_JITTER_SECONDS: "0",
    // Never the aggregators' live APIs: their routes are built for Base, not this devnet.
    AGGREGATORS_ENABLED: "false",
    // Only for recording the assistant's evals on the live models (`recordEvalsTo` in `RecordedModel`).
    ...(process.env["ASSISTANT_EVALS_RECORD"] === undefined
      ? {}
      : { ANTHROPIC_API_KEY: process.env["ANTHROPIC_API_KEY"] ?? "" })
  }))
}))
