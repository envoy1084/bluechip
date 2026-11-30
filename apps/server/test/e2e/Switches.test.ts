import { Devnet } from "@bluechip/devnet/Devnet"
import type { IntentId } from "@bluechip/domain/Ids"
import { Usdc } from "@bluechip/domain/market/Units"
import { assert, describe, layer } from "@effect/vitest"
import { and, eq, sql } from "drizzle-orm"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schedule from "effect/Schedule"
import * as Stream from "effect/Stream"
import { Database } from "../../src/platform/db/Database.ts"
import { events } from "../../src/platform/eventlog/tables.ts"
import { nvdaAgent } from "../fixtures/Specs.ts"
import { TestModels } from "../utils/TestModels.ts"
import { TestServer } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

// The server's switches are its own (`ownSwitches`): turning them here stops no other file's trades. Each test turns
// what it needs, and turns it back on before it ends.
layer(
  TestUsers.layer.pipe(
    Layer.provideMerge(TestServer("cluster_e2e_switches", { models: TestModels, ownSwitches: true }))
  ),
  {
    excludeTestServices: true, // The desk's workflow, the bundler and the chain run on the real clock.
    timeout: "60 seconds"
  }
)("switches", (it) => {
  describe("POST /api/intents, an agent's trade", () => {
    it.effect("trading off: blocked as Switched, with the reason", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const user = yield* users.make
        const admin = yield* users.admin("admin")
        const lock = yield* user.client.agents.create({
          payload: { requestId: crypto.randomUUID() as never, name: "Buyer" as never, template: null, spec: nvdaAgent }
        })
        yield* user.client.agents.confirm({
          params: { id: lock.id },
          payload: { credential: user.passkey.assert(lock.options["challenge"] as string) }
        })
        yield* user.client.agents.agent({ params: { id: lock.agent.id } }).pipe(
          Effect.repeat({
            until: (current) => current.status !== "locking" && current.status !== "draft",
            schedule: Schedule.spaced("250 millis"),
            times: 20
          })
        )
        yield* admin.client.admin.setSwitch({
          params: { name: "trading" },
          payload: { requestId: crypto.randomUUID() as never, on: false, stocks: [], reason: "Base is congested." }
        })

        const created = yield* user.client.intents.create({
          payload: {
            requestId: crypto.randomUUID() as never,
            agentId: lock.agent.id,
            leg: { symbol: "NVDA", side: "buy", amount: { usdc: Usdc.make(20_000_000n) } }
          }
        })
        const ended = yield* user.client.intents.intent({ params: { id: (created as { readonly id: IntentId }).id } })
          .pipe(
            Effect.repeat({
              until: (intent) => ["filled", "failed", "blocked", "expired", "cancelled"].includes(intent.status),
              schedule: Schedule.spaced("250 millis"),
              times: 30
            })
          )
        yield* admin.client.admin.setSwitch({
          params: { name: "trading" },
          payload: { requestId: crypto.randomUUID() as never, on: true, stocks: [], reason: "Base is clear." }
        })

        assert.deepStrictEqual([ended.status, ended.decision], [
          "blocked",
          { _tag: "Switched", reason: "Base is congested." }
        ])
      }))

    it.effect("trading off for AAPL only: NVDA's buy passes and is sent; with NVDA off, a preview says Switched", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        yield* devnet.alignPools
        const users = yield* TestUsers
        const user = yield* users.make
        const admin = yield* users.admin("admin")
        yield* devnet.fund(user.account, "USDC", 200_000_000n)
        const lock = yield* user.client.agents.create({
          payload: { requestId: crypto.randomUUID() as never, name: "Buyer" as never, template: null, spec: nvdaAgent }
        })
        yield* user.client.agents.confirm({
          params: { id: lock.id },
          payload: { credential: user.passkey.assert(lock.options["challenge"] as string) }
        })
        yield* user.client.agents.agent({ params: { id: lock.agent.id } }).pipe(
          Effect.repeat({
            until: (current) => current.status !== "locking" && current.status !== "draft",
            schedule: Schedule.spaced("250 millis"),
            times: 20
          })
        )
        const leg = { symbol: "NVDA", side: "buy", amount: { usdc: Usdc.make(20_000_000n) } } as const
        yield* admin.client.admin.setSwitch({
          params: { name: "trading" },
          payload: { requestId: crypto.randomUUID() as never, on: false, stocks: ["AAPL"], reason: "Apple halted." }
        })

        const created = yield* user.client.intents.create({
          payload: { requestId: crypto.randomUUID() as never, agentId: lock.agent.id, leg }
        })
        // Decided once it leaves `proposed` and `deciding`; its fill is the desk's own tests'.
        const decided = yield* user.client.intents.intent({
          params: { id: (created as { readonly id: IntentId }).id }
        }).pipe(
          Effect.repeat({
            until: (intent) => intent.status !== "proposed" && intent.status !== "deciding",
            schedule: Schedule.spaced("250 millis"),
            times: 30
          })
        )
        yield* admin.client.admin.setSwitch({
          params: { name: "trading" },
          payload: { requestId: crypto.randomUUID() as never, on: false, stocks: ["NVDA"], reason: "Nvidia halted." }
        })
        const preview = yield* user.client.intents.preview({ payload: { agentId: lock.agent.id, leg } })
        yield* admin.client.admin.setSwitch({
          params: { name: "trading" },
          payload: { requestId: crypto.randomUUID() as never, on: true, stocks: [], reason: "Trading again." }
        })

        assert.deepStrictEqual([decided.decision?._tag, preview], [
          "Passes",
          { _tag: "Switched", reason: "Nvidia halted." }
        ])
      }))
  })

  describe("POST /api/trades and POST /api/trades/route, your own trade", () => {
    it.effect("trading off: both refused as Paused; back on, the trade prepares", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        yield* devnet.alignPools
        const users = yield* TestUsers
        const user = yield* users.make
        const admin = yield* users.admin("admin")
        yield* devnet.fund(user.account, "USDC", 100_000_000n)
        const trade = {
          requestId: crypto.randomUUID() as never,
          symbol: "NVDA",
          side: "buy",
          amount: { usdc: Usdc.make(25_000_000n) }
        } as const
        yield* admin.client.admin.setSwitch({
          params: { name: "trading" },
          payload: { requestId: crypto.randomUUID() as never, on: false, stocks: ["NVDA"], reason: "Nvidia halted." }
        })

        const prepare = yield* user.client.trades.prepare({ payload: trade }).pipe(Effect.flip)
        const route = yield* user.client.trades.route({
          payload: { tokenIn: "USDC", tokenOut: "NVDA", amountIn: 25_000_000n }
        }).pipe(Effect.flip)
        yield* admin.client.admin.setSwitch({
          params: { name: "trading" },
          payload: { requestId: crypto.randomUUID() as never, on: true, stocks: [], reason: "Trading again." }
        })
        const prepared = yield* user.client.trades.prepare({ payload: trade })

        assert.deepStrictEqual(
          [prepare, route].map((refused) =>
            refused._tag === "Paused" && [refused.switch, refused.stocks, refused.reason]
          ),
          [["trading", ["NVDA"], "Nvidia halted."], ["trading", ["NVDA"], "Nvidia halted."]]
        )
        assert.strictEqual(prepared.quote.symbol, "NVDA")
      }))
  })

  describe("POST /api/assistant/run", () => {
    it.effect("the assistant off: refused as Paused, the message not stored; back on, it answers", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const user = yield* users.make
        const admin = yield* users.admin("admin")
        const conversation = yield* user.client.assistant.startConversation({ payload: { agentId: null } })
        const input = () => ({
          threadId: conversation.id,
          runId: crypto.randomUUID(),
          messages: [{ id: crypto.randomUUID(), role: "user" as const, content: "Hello" }],
          tools: [],
          context: []
        })
        yield* admin.client.admin.setSwitch({
          params: { name: "assistant" },
          payload: { requestId: crypto.randomUUID() as never, on: false, stocks: [], reason: "Model upgrade." }
        })

        const refused = yield* user.client.assistant.run({ payload: input() }).pipe(Effect.flip)
        const before = yield* user.client.assistant.conversation({ params: { id: conversation.id } })
        yield* admin.client.admin.setSwitch({
          params: { name: "assistant" },
          payload: { requestId: crypto.randomUUID() as never, on: true, stocks: [], reason: "Upgraded." }
        })
        const answered = yield* user.client.assistant.run({ payload: input() }).pipe(
          Effect.flatMap((response) => Stream.runCollect(response.body))
        )

        assert.deepStrictEqual(refused._tag === "Paused" && [refused.switch, refused.reason], [
          "assistant",
          "Model upgrade."
        ])
        assert.deepStrictEqual(before.messages, [])
        assert.strictEqual(answered.at(-1)?.type, "RUN_FINISHED")
      }))
  })

  describe("POST /api/admin/switches/:name", () => {
    it.effect("each change is told as SwitchChanged, bluechip's own event", () =>
      Effect.gen(function*() {
        const admin = yield* (yield* TestUsers).admin("admin")
        const db = yield* Database

        yield* admin.client.admin.setSwitch({
          params: { name: "telegram" },
          payload: { requestId: crypto.randomUUID() as never, on: false, stocks: [], reason: "Bot maintenance." }
        })
        yield* admin.client.admin.setSwitch({
          params: { name: "telegram" },
          payload: { requestId: crypto.randomUUID() as never, on: true, stocks: [], reason: "Bot is back." }
        })
        const told = yield* db.select({ userId: events.userId, payload: events.payload }).from(events).where(and(
          eq(events.type, "SwitchChanged"),
          sql`${events.payload}->>'by' = ${admin.id}`
        )).orderBy(events.at).pipe(Effect.orDie)

        assert.deepStrictEqual(told, [
          {
            userId: null,
            payload: { _tag: "SwitchChanged", name: "telegram", on: false, by: admin.id, reason: "Bot maintenance." }
          },
          {
            userId: null,
            payload: { _tag: "SwitchChanged", name: "telegram", on: true, by: admin.id, reason: "Bot is back." }
          }
        ])
      }))
  })
})
