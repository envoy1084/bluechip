import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as HttpClient from "effect/http/HttpClient"
import { TestServer } from "../utils/TestServer.ts"

layer(TestServer("cluster_e2e_smoke"), { excludeTestServices: true, timeout: "60 seconds" })("TestServer", (it) => {
  describe("GET /api/version", () => {
    it.effect("answers", () =>
      Effect.gen(function*() {
        const response = yield* HttpClient.get("/api/version")
        assert.strictEqual(response.status, 200)
      }))
  })
})
