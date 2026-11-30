// An in-process HTTP client for tests of an adapter at the platform's edge: each request is answered from the routes
// the test sets (method and path to a status and JSON body; anything else 404s), and every request is kept, so a
// test reads what was asked and what came back without the network.
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as Layer from "effect/Layer"
import * as Ref from "effect/Ref"

/** A request as the test sees it: method, URL and JSON body. */
export interface SeenRequest {
  readonly method: string
  readonly url: URL
  readonly body: unknown
}

/** The answers a test sets, and the requests made. */
export class TestHttp extends Context.Service<TestHttp, {
  /** Answers `method path` (`"GET /base/api/v1/routes"`) with `status` and `body` from now on. */
  readonly answer: (route: string, status: number, body: unknown) => Effect.Effect<void>
  readonly requests: Effect.Effect<ReadonlyArray<SeenRequest>>
}>()("@bluechip/server/test/TestHttp") {
  static readonly layer = Layer.effectContext(Effect.gen(function*() {
    const answers = yield* Ref.make(new Map<string, { readonly status: number; readonly body: unknown }>())
    const seen = yield* Ref.make<ReadonlyArray<SeenRequest>>([])

    const client = HttpClient.make((request, url) =>
      Effect.gen(function*() {
        const body = request.body._tag === "Uint8Array" ? JSON.parse(new TextDecoder().decode(request.body.body)) : null
        yield* Ref.update(seen, (all) => [...all, { method: request.method, url, body }])
        const answer = (yield* Ref.get(answers)).get(`${request.method} ${url.pathname}`)
        return HttpClientResponse.fromWeb(
          request,
          new Response(JSON.stringify(answer?.body ?? { message: "not found" }), {
            status: answer?.status ?? 404,
            headers: { "content-type": "application/json" }
          })
        )
      })
    )

    return Context.make(HttpClient.HttpClient, client).pipe(
      Context.add(
        TestHttp,
        TestHttp.of({
          answer: (route, status, body) => Ref.update(answers, (all) => new Map(all).set(route, { status, body })),
          requests: Ref.get(seen)
        })
      )
    )
  }))
}
