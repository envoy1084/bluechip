// The stores of the server's platform, as tests reach them: Valkey's test database, the test database through
// PgBouncer, the S3-compatible store's test bucket, each a layer with its settings given.
import * as NodeRedis from "@effect/platform-node/NodeRedis"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Redis from "effect/persistence/Redis"
import { Database } from "../../src/platform/db/Database.ts"
import { ObjectStorage } from "../../src/platform/storage/ObjectStorage.ts"
import { testPooledDatabaseUrl, testStorage, testValkeyUrl } from "./TestConfig.ts"

/** Valkey's test database; fresh, so each use is its own connection (a process of its own, for live events). */
export const TestValkey = () => Layer.fresh(NodeRedis.layer({ url: testValkeyUrl }))

/** The test database, through PgBouncer in transaction mode. */
export const TestDatabase = Database.layer.pipe(
  Layer.provide(ConfigProvider.layer(ConfigProvider.fromEnvRecord({ DATABASE_URL: testPooledDatabaseUrl })))
)

/** The tests' bucket. */
export const TestObjectStorage = ObjectStorage.layerS3.pipe(
  Layer.provide(ConfigProvider.layer(ConfigProvider.fromEnvRecord({
    STORAGE_ENDPOINT: testStorage.endpoint,
    STORAGE_BUCKET: testStorage.bucket,
    STORAGE_ACCESS_KEY_ID: testStorage.accessKeyId,
    STORAGE_SECRET_ACCESS_KEY: testStorage.secretAccessKey
  })))
)

/**
 * Valkey down: Effect's `Redis` over a connection that fails every command, as a lost Valkey does once the server
 * runs (the client would otherwise refuse to start without it).
 */
export const ValkeyDown = Layer.effect(
  Redis.Redis,
  Redis.make({
    send: () => Effect.fail(new Redis.RedisError({ cause: new Error("connection refused") })),
    subscribe: () => Effect.fail(new Redis.RedisError({ cause: new Error("connection refused") })),
    connect: Effect.fail(new Redis.RedisError({ cause: new Error("connection refused") }))
  })
)
