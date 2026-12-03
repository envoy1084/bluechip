import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer"
import { assert, describe, layer } from "@effect/vitest"
import * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as Layer from "effect/Layer"
import * as Ref from "effect/Ref"
import { IdempotencyMiddleware } from "../../../../src/platform/http/Idempotency.ts"
import { TestCallers } from "../../../utils/TestCallers.ts"
import { TestValkey } from "../../../utils/TestStores.ts"

// What the routes behind the middleware did: how many times each ran, and the gate the slow one waits at.
class Handled extends Context.Service<Handled, {
  readonly calls: Ref.Ref<number>
  readonly started: Deferred.Deferred<void>
  readonly release: Deferred.Deferred<void>
}>()("test/Idempotency/Handled") {}

const routes = Layer.mergeAll(
  HttpRouter.add(
    "POST",
    "/orders",
    Effect.gen(function*() {
      const handled = yield* Handled
      const body = yield* (yield* HttpServerRequest.HttpServerRequest).text
      const call = yield* Ref.updateAndGet(handled.calls, (calls) => calls + 1)
      return HttpServerResponse.jsonUnsafe({ call, body }, { status: 201 })
    }).pipe(Effect.orDie)
  ),
  HttpRouter.add(
    "POST",
    "/slow",
    Effect.gen(function*() {
      const handled = yield* Handled
      yield* Deferred.succeed(handled.started, undefined)
      yield* Deferred.await(handled.release)
      return HttpServerResponse.text("done")
    })
  ),
  HttpRouter.add(
    "GET",
    "/orders",
    Effect.gen(function*() {
      const call = yield* Ref.updateAndGet((yield* Handled).calls, (calls) => calls + 1)
      return HttpServerResponse.jsonUnsafe({ call })
    })
  ),
  IdempotencyMiddleware
)

const TestServer = HttpRouter.serve(routes).pipe(
  Layer.provideMerge(NodeHttpServer.layerTest),
  Layer.provideMerge(Layer.effect(
    Handled,
    Effect.all({
      calls: Ref.make(0),
      started: Deferred.make<void>(),
      release: Deferred.make<void>()
    })
  )),
  Layer.provide(TestValkey()),
  Layer.provide(TestCallers)
)

layer(TestServer)("IdempotencyMiddleware", (it) => {
  const post = (path: string, key: string | undefined, body: string) =>
    HttpClient.execute(
      HttpClientRequest.post(path).pipe(
        HttpClientRequest.bodyText(body, "application/json"),
        key === undefined ? (request) => request : HttpClientRequest.setHeader("idempotency-key", key)
      )
    )

  describe("POST with an Idempotency-Key", () => {
    it.effect("a repeat gets the first reply, and the route runs once", () =>
      Effect.gen(function*() {
        const key = crypto.randomUUID()
        const before = yield* Ref.get((yield* Handled).calls)

        const first = yield* post("/orders", key, `{"stock":"NVDA"}`)
        const second = yield* post("/orders", key, `{"stock":"NVDA"}`)

        assert.deepStrictEqual(
          [first.status, yield* first.text, second.status, yield* second.text, second.headers["idempotent-replayed"]],
          [
            201,
            `{"call":${before + 1},"body":"{\\"stock\\":\\"NVDA\\"}"}`,
            201,
            `{"call":${before + 1},"body":"{\\"stock\\":\\"NVDA\\"}"}`,
            "true"
          ]
        )
      }))

    it.effect("422: the same key with another body", () =>
      Effect.gen(function*() {
        const key = crypto.randomUUID()
        yield* post("/orders", key, `{"stock":"NVDA"}`)

        const reused = yield* post("/orders", key, `{"stock":"AAPL"}`)

        assert.strictEqual(reused.status, 422)
      }))

    it.effect("409: the same key while the first request is still running", () =>
      Effect.gen(function*() {
        const handled = yield* Handled
        const key = crypto.randomUUID()
        const first = yield* Effect.forkChild(post("/slow", key, "{}"))
        yield* Deferred.await(handled.started)

        const second = yield* post("/slow", key, "{}")
        yield* Deferred.succeed(handled.release, undefined)
        const firstResponse = yield* Fiber.join(first)

        assert.deepStrictEqual([second.status, firstResponse.status], [409, 200])
      }))
  })

  describe("requests it leaves alone", () => {
    it.effect("a POST without a key runs every time", () =>
      Effect.gen(function*() {
        const before = yield* Ref.get((yield* Handled).calls)

        yield* post("/orders", undefined, "{}")
        yield* post("/orders", undefined, "{}")

        assert.strictEqual(yield* Ref.get((yield* Handled).calls), before + 2)
      }))

    it.effect("a GET with a key runs every time", () =>
      Effect.gen(function*() {
        const before = yield* Ref.get((yield* Handled).calls)
        const get = HttpClient.execute(
          HttpClientRequest.get("/orders").pipe(
            HttpClientRequest.setHeader("idempotency-key", crypto.randomUUID())
          )
        )

        yield* get
        yield* get

        assert.strictEqual(yield* Ref.get((yield* Handled).calls), before + 2)
      }))
  })
})
