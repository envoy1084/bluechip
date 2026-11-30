import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer"
import { assert, describe, layer } from "@effect/vitest"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpRouter from "effect/http/HttpRouter"
import * as Layer from "effect/Layer"
import type * as Redis from "effect/persistence/Redis"
import * as Redacted from "effect/Redacted"
import { engineLayer } from "../../../../src/platform/engine/Engine.ts"
import { HealthRoutes } from "../../../../src/platform/http/Health.ts"
import { testEngineDatabaseUrl } from "../../../utils/TestConfig.ts"
import { TestDatabase, TestValkey, ValkeyDown } from "../../../utils/TestStores.ts"

// The engine as a client only (`api`): readiness reads its database, and it hosts nothing a test would share.
const Engine = engineLayer({
  role: "api",
  databaseUrl: Redacted.make(testEngineDatabaseUrl),
  host: "localhost",
  port: 0,
  tablePrefix: "cluster_health"
})

// An `api` process: the chain watch's freshness is `control`'s to report.
const serverWith = <E>(valkey: Layer.Layer<Redis.Redis, E>) =>
  HttpRouter.serve(HealthRoutes).pipe(
    Layer.provideMerge(NodeHttpServer.layerTest),
    Layer.provide([TestDatabase, Engine, valkey]),
    Layer.provide(ConfigProvider.layer(ConfigProvider.fromEnvRecord({ ROLE: "api" })))
  )

describe("GET /health/ready", () => {
  layer(serverWith(TestValkey()))("with every store up", (it) => {
    it.effect("200: ready", () =>
      Effect.gen(function*() {
        const response = yield* HttpClient.get("/health/ready")

        assert.deepStrictEqual([response.status, yield* response.json], [200, {
          status: "ready",
          database: true,
          engineDatabase: true,
          valkey: true,
          chainWatch: true
        }])
      }))

    it.effect("GET /health/live: 200", () =>
      Effect.gen(function*() {
        assert.strictEqual((yield* HttpClient.get("/health/live")).status, 200)
      }))
  })

  layer(serverWith(ValkeyDown))("with Valkey down", (it) => {
    it.effect("503: not ready, saying which store", () =>
      Effect.gen(function*() {
        const response = yield* HttpClient.get("/health/ready")

        assert.deepStrictEqual([response.status, yield* response.json], [503, {
          status: "unavailable",
          database: true,
          engineDatabase: true,
          valkey: false,
          chainWatch: true
        }])
      }))
  })
})
