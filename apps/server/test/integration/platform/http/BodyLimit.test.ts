import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer"
import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as Layer from "effect/Layer"
import * as Stream from "effect/Stream"
import { BodyLimitMiddleware } from "../../../../src/platform/http/BodyLimit.ts"
import { IdempotencyMiddleware } from "../../../../src/platform/http/Idempotency.ts"
import { TestCallers } from "../../../utils/TestCallers.ts"
import { TestValkey } from "../../../utils/TestStores.ts"

// Routes answering with how many bytes of body they read.
const read = Effect.gen(function*() {
  const body = yield* (yield* HttpServerRequest.HttpServerRequest).arrayBuffer
  return HttpServerResponse.text(String(body.byteLength))
}).pipe(Effect.catch(() => Effect.succeed(HttpServerResponse.empty({ status: 400 }))))

const server = HttpRouter.serve(Layer.mergeAll(
  HttpRouter.add("POST", "/api/agents", read),
  HttpRouter.add("POST", "/api/sync/t", read),
  BodyLimitMiddleware,
  IdempotencyMiddleware
)).pipe(
  Layer.provideMerge(NodeHttpServer.layerTest),
  Layer.provide(TestValkey()),
  Layer.provide(TestCallers)
)

const KiB = 1024

layer(server)("BodyLimitMiddleware", (it) => {
  describe("a body with its length", () => {
    it.effect("256 KiB: read", () =>
      Effect.gen(function*() {
        const response = yield* HttpClient.execute(
          HttpClientRequest.post("/api/agents").pipe(HttpClientRequest.bodyUint8Array(new Uint8Array(256 * KiB)))
        )

        assert.deepStrictEqual([response.status, yield* response.text], [200, String(256 * KiB)])
      }))

    it.effect("a byte over 256 KiB: 413, unread", () =>
      Effect.gen(function*() {
        const response = yield* HttpClient.execute(
          HttpClientRequest.post("/api/agents").pipe(HttpClientRequest.bodyUint8Array(new Uint8Array(256 * KiB + 1)))
        )

        assert.strictEqual(response.status, 413)
      }))

    it.effect("a telemetry batch of 512 KiB: read, its route allowing 1 MiB", () =>
      Effect.gen(function*() {
        const response = yield* HttpClient.execute(
          HttpClientRequest.post("/api/sync/t").pipe(HttpClientRequest.bodyUint8Array(new Uint8Array(512 * KiB)))
        )

        assert.deepStrictEqual([response.status, yield* response.text], [200, String(512 * KiB)])
      }))
  })

  describe("a body streamed without its length", () => {
    it.effect("over 256 KiB: cut off as it is read, so the route fails to read it", () =>
      Effect.gen(function*() {
        const response = yield* HttpClient.execute(
          HttpClientRequest.post("/api/agents").pipe(
            HttpClientRequest.bodyStream(Stream.make(new Uint8Array(200 * KiB), new Uint8Array(200 * KiB)))
          )
        )

        assert.strictEqual(response.status, 400)
      }))

    it.effect("over 256 KiB with an Idempotency-Key, read first by its middleware: 413", () =>
      Effect.gen(function*() {
        const response = yield* HttpClient.execute(
          HttpClientRequest.post("/api/agents").pipe(
            HttpClientRequest.setHeader("idempotency-key", crypto.randomUUID()),
            HttpClientRequest.bodyStream(Stream.make(new Uint8Array(200 * KiB), new Uint8Array(200 * KiB)))
          )
        )

        assert.strictEqual(response.status, 413)
      }))
  })
})
