import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer"
import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as Layer from "effect/Layer"
import { EventContext, withCorrelation } from "../../../../src/platform/eventlog/EventContext.ts"
import { RequestIdMiddleware } from "../../../../src/platform/http/RequestId.ts"
import { TestCallers } from "../../../utils/TestCallers.ts"

// A route answering with the work its writes would belong to.
const server = HttpRouter.serve(Layer.merge(
  HttpRouter.add(
    "GET",
    "/work",
    Effect.gen(function*() {
      return HttpServerResponse.jsonUnsafe(yield* EventContext)
    })
  ),
  RequestIdMiddleware
)).pipe(Layer.provideMerge(NodeHttpServer.layerTest), Layer.provide(TestCallers))

layer(server)("RequestIdMiddleware", (it) => {
  it.effect("a request is the work its writes belong to: its id, as their correlation, and the client", () =>
    Effect.gen(function*() {
      const response = yield* HttpClient.execute(
        HttpClientRequest.get("/work").pipe(
          HttpClientRequest.setHeaders({
            "x-request-id": "request-42",
            "x-forwarded-for": "203.0.113.7",
            "user-agent": "curl/8.7.1"
          })
        )
      )

      assert.deepStrictEqual(yield* response.json, {
        requestId: "request-42",
        correlationId: "request-42",
        causationId: null,
        client: { address: "203.0.113.7", userAgent: "curl/8.7.1" }
      })
    }))
})

describe("withCorrelation", () => {
  layer(Layer.empty)((it) => {
    it.effect("names the work, keeping the request", () =>
      Effect.gen(function*() {
        const work = yield* Effect.gen(function*() {
          return yield* EventContext
        }).pipe(
          withCorrelation("run-7"),
          Effect.provideService(EventContext, {
            requestId: "request-1",
            correlationId: "request-1",
            causationId: null,
            client: null
          })
        )

        assert.deepStrictEqual([work.requestId, work.correlationId], ["request-1", "run-7"])
      }))
  })
})
