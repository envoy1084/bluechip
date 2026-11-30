import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { TestServer } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

layer(TestUsers.layer.pipe(Layer.provideMerge(TestServer("cluster_e2e_system"))), {
  excludeTestServices: true,
  timeout: "60 seconds"
})("system", (it) => {
  describe("GET /api/system/status", () => {
    // Switches are bluechip's own, shared by every test server: none is switched off here.
    it.effect("everything on: nothing off, the bundler answering", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make

        const status = yield* user.client.system.status()

        assert.deepStrictEqual({ off: status.off, bundlerHealthy: status.bundlerHealthy }, {
          off: [],
          bundlerHealthy: true
        })
      }))
  })
})
