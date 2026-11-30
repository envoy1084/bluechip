import type { Address } from "@bluechip/domain/Ids"
import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { Memories } from "../../src/modules/memory/Memories.ts"
import { TestServer } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

layer(TestUsers.layer.pipe(Layer.provideMerge(TestServer("cluster_e2e_memory"))), {
  excludeTestServices: true,
  timeout: "60 seconds"
})("memory", (it) => {
  describe("Memories.remember", () => {
    it.effect("a third memory past a plan of two: the oldest goes to make room", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const user = yield* users.make
        const admin = yield* users.admin("admin")
        yield* admin.client.admin.setOverride({
          params: { id: user.id },
          payload: {
            requestId: crypto.randomUUID() as never,
            key: "memory.maxItems",
            value: 2,
            until: null,
            reason: "A small memory"
          }
        })
        const memories = yield* Memories
        const owner = { id: user.id, account: user.account as Address }
        for (const text of ["Likes chips", "Holds for years", "Never sells at a loss"]) {
          yield* memories.remember(owner, { kind: "preference", text, agentId: null, messageId: null })
        }

        const kept = yield* user.client.assistant.memories({ query: {} })

        assert.deepStrictEqual(kept.map((memory) => memory.text), ["Never sells at a loss", "Holds for years"])
      }))
  })
})
