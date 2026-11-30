import { BluechipApi } from "@bluechip/domain/Api"
import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as HttpApiClient from "effect/http-api/HttpApiClient"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import { TestServer } from "../utils/TestServer.ts"

layer(TestServer("cluster_e2e_rates"), { excludeTestServices: true, timeout: "60 seconds" })("rate limits", (it) => {
  describe("POST /api/auth/login/options", () => {
    it.effect("the eleventh from one address in a minute: 429, with when to try again", () =>
      Effect.gen(function*() {
        // An address of the test's own: limits are kept per address in the shared store.
        const address = `198.51.100.${Math.floor(Math.random() * 250) + 1}-${crypto.randomUUID()}`
        const http = (yield* HttpClient.HttpClient).pipe(
          HttpClient.mapRequest(HttpClientRequest.setHeader("x-forwarded-for", address))
        )
        const client = yield* HttpApiClient.make(BluechipApi).pipe(Effect.provideService(HttpClient.HttpClient, http))
        for (let n = 0; n < 10; n++) yield* client.auth.loginOptions()

        const response = yield* http.post("/api/auth/login/options")

        assert.deepStrictEqual([response.status, Number(response.headers["retry-after"]) > 0], [429, true])
      }))
  })
})
