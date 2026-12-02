import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer"
import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as Layer from "effect/Layer"
import { consume, RateLimiterLive, RateLimitMiddleware } from "../../../../src/platform/ratelimit/RateLimits.ts"
import { TestCallers } from "../../../utils/TestCallers.ts"
import { TestValkey, ValkeyDown } from "../../../utils/TestStores.ts"

describe("consume", () => {
  layer(RateLimiterLive.pipe(Layer.provide(TestValkey())))("with Valkey", (it) => {
    it.effect("the 10th sign-in a minute from one address passes", () =>
      Effect.gen(function*() {
        const address = crypto.randomUUID()
        for (let attempt = 1; attempt < 10; attempt++) yield* consume("auth", address)

        yield* consume("auth", address)
      }))

    it.effect("the 11th is refused, with when to try again", () =>
      Effect.gen(function*() {
        const address = crypto.randomUUID()
        for (let attempt = 1; attempt <= 10; attempt++) yield* consume("auth", address)

        const refused = yield* Effect.flip(consume("auth", address))

        assert.deepStrictEqual(
          [
            refused._tag,
            refused.class,
            refused.unavailable,
            refused.retryAfterSeconds > 0 && refused.retryAfterSeconds <= 60
          ],
          ["RateLimited", "auth", false, true]
        )
      }))

    it.effect("one subject's limit leaves another's alone", () =>
      Effect.gen(function*() {
        const busy = crypto.randomUUID()
        for (let attempt = 1; attempt <= 10; attempt++) yield* consume("auth", busy)

        yield* consume("auth", crypto.randomUUID())
      }))
  })

  layer(Layer.fresh(RateLimiterLive).pipe(Layer.provide(ValkeyDown)))("with Valkey down", (it) => {
    it.effect("a read goes through", () => consume("read", crypto.randomUUID()))

    it.effect.each(["auth", "write", "trade", "assistant"] as const)(
      "%s is refused, to try again in a minute",
      (rateClass) =>
        Effect.gen(function*() {
          const refused = yield* Effect.flip(consume(rateClass, crypto.randomUUID()))

          assert.deepStrictEqual([refused.unavailable, refused.retryAfterSeconds], [true, 60])
        })
    )
  })
})

describe("RateLimitMiddleware", () => {
  const server = HttpRouter.serve(Layer.mergeAll(
    HttpRouter.add("POST", "/api/auth/login/options", Effect.succeed(HttpServerResponse.text("challenge"))),
    HttpRouter.add("GET", "/api/events", Effect.succeed(HttpServerResponse.text("stream"))),
    RateLimitMiddleware
  )).pipe(
    Layer.provideMerge(NodeHttpServer.layerTest),
    Layer.provide(Layer.fresh(RateLimiterLive).pipe(Layer.provide(TestValkey()))),
    Layer.provide(TestCallers)
  )

  layer(server)((it) => {
    it.effect("429 with Retry-After past the class's limit", () =>
      Effect.gen(function*() {
        const address = `198.51.100.${Math.floor(Math.random() * 250)}-${crypto.randomUUID()}`
        const signIn = HttpClient.execute(
          HttpClientRequest.post("/api/auth/login/options").pipe(
            HttpClientRequest.setHeader("x-forwarded-for", address)
          )
        )
        for (let attempt = 1; attempt <= 10; attempt++) yield* signIn

        const refused = yield* signIn

        assert.deepStrictEqual(
          [
            refused.status,
            Number(refused.headers["retry-after"]) > 0,
            (yield* refused.json as Effect.Effect<{ class: string }>).class
          ],
          [429, true, "auth"]
        )
      }))

    it.effect("a made-up session cookie on each request: limited by the address", () =>
      Effect.gen(function*() {
        const address = `198.51.100.${Math.floor(Math.random() * 250)}-${crypto.randomUUID()}`
        const open = HttpClient.execute(
          HttpClientRequest.get("/api/events").pipe(
            HttpClientRequest.setHeaders({
              "x-forwarded-for": address,
              cookie: `bluechip_session=made-up-${crypto.randomUUID()}`
            })
          )
        )
        for (let attempt = 1; attempt <= 10; attempt++) yield* open

        const refused = yield* open

        assert.strictEqual(refused.status, 429)
      }))

    it.effect("a live session: limited by the session, from any address", () =>
      Effect.gen(function*() {
        const cookie = `bluechip_session=live-${crypto.randomUUID()}`
        const open = (address: string) =>
          HttpClient.execute(
            HttpClientRequest.get("/api/events").pipe(
              HttpClientRequest.setHeaders({ "x-forwarded-for": address, cookie })
            )
          )
        for (let attempt = 1; attempt <= 10; attempt++) yield* open(crypto.randomUUID())

        const refused = yield* open(crypto.randomUUID())

        assert.strictEqual(refused.status, 429)
      }))
  })
})
