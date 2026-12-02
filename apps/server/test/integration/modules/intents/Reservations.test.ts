import { Devnet } from "@bluechip/devnet/Devnet"
import * as DevnetTest from "@bluechip/devnet/DevnetTest"
import type { SigningRequestId } from "@bluechip/domain/Ids"
import { assert, describe, layer } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as TestClock from "effect/testing/TestClock"
import { typeid } from "typeid-js"
import { Reservations } from "../../../../src/modules/intents/Reservations.ts"
import { EventLog } from "../../../../src/platform/eventlog/EventLog.ts"
import { TestAccounts } from "../../../utils/TestAccounts.ts"
import { TestEventLog } from "../../../utils/TestEventLog.ts"

layer(
  Layer.mergeAll(Reservations.layer, TestAccounts.layer).pipe(
    Layer.provideMerge(TestEventLog),
    Layer.provideMerge(DevnetTest.layer)
  )
)("Reservations", (it) => {
  describe("reserve", () => {
    it.effect("two buys on two lanes spending more than the cash: the first held, the second short", () =>
      Effect.gen(function*() {
        const accounts = yield* TestAccounts
        const reservations = yield* Reservations
        const { address, userId } = yield* accounts.make()
        yield* (yield* Devnet).fund(address, "USDC", 100_000_000n)
        const [first, second] = [yield* accounts.intent(userId), yield* accounts.intent(userId)]
        const until = DateTime.add(yield* DateTime.now, { minutes: 10 })

        const held = yield* reservations.reserve({ holder: first, userId, account: address }, [
          { asset: "USDC", amount: 70_000_000n }
        ], until)
        const short = yield* reservations.reserve({ holder: second, userId, account: address }, [
          { asset: "USDC", amount: 40_000_000n }
        ], until)

        assert.deepStrictEqual([held, short], [
          { _tag: "Held" },
          { _tag: "Short", asset: "USDC", available: 30_000_000n }
        ])
      }))

    it.effect("the first released: the second held", () =>
      Effect.gen(function*() {
        const accounts = yield* TestAccounts
        const reservations = yield* Reservations
        const { address, userId } = yield* accounts.make()
        yield* (yield* Devnet).fund(address, "USDC", 100_000_000n)
        const [first, second] = [yield* accounts.intent(userId), yield* accounts.intent(userId)]
        const until = DateTime.add(yield* DateTime.now, { minutes: 10 })
        yield* reservations.reserve({ holder: first, userId, account: address }, [
          { asset: "USDC", amount: 70_000_000n }
        ], until)

        yield* reservations.release(first)
        const held = yield* reservations.reserve({ holder: second, userId, account: address }, [
          { asset: "USDC", amount: 40_000_000n }
        ], until)
        const events = yield* (yield* EventLog).read({
          userId,
          types: ["ReservationHeld", "ReservationReleased"],
          limit: 10
        })

        assert.deepStrictEqual(held, { _tag: "Held" })
        assert.deepStrictEqual(events.map((envelope) => envelope.event), [
          { _tag: "ReservationHeld", intentId: first, asset: "USDC", amount: 70_000_000n },
          { _tag: "ReservationReleased", intentId: first, asset: "USDC", amount: 70_000_000n },
          { _tag: "ReservationHeld", intentId: second, asset: "USDC", amount: 40_000_000n }
        ])
      }))

    it.effect("a reservation past its time: no longer counted", () =>
      Effect.gen(function*() {
        const accounts = yield* TestAccounts
        const reservations = yield* Reservations
        const { address, userId } = yield* accounts.make()
        yield* (yield* Devnet).fund(address, "USDC", 100_000_000n)
        const [first, second] = [yield* accounts.intent(userId), yield* accounts.intent(userId)]
        yield* reservations.reserve({ holder: first, userId, account: address }, [
          { asset: "USDC", amount: 70_000_000n }
        ], DateTime.add(yield* DateTime.now, { minutes: 10 }))

        yield* TestClock.adjust("11 minutes")
        const held = yield* reservations.reserve({ holder: second, userId, account: address }, [
          { asset: "USDC", amount: 40_000_000n }
        ], DateTime.add(yield* DateTime.now, { minutes: 10 }))

        assert.deepStrictEqual(held, { _tag: "Held" })
      }))

    it.effect("the same intent reserving again: held once, not twice", () =>
      Effect.gen(function*() {
        const accounts = yield* TestAccounts
        const reservations = yield* Reservations
        const { address, userId } = yield* accounts.make()
        yield* (yield* Devnet).fund(address, "USDC", 100_000_000n)
        const [first, second] = [yield* accounts.intent(userId), yield* accounts.intent(userId)]
        const until = DateTime.add(yield* DateTime.now, { minutes: 10 })
        const need = [{ asset: "USDC" as const, amount: 60_000_000n }]
        yield* reservations.reserve({ holder: first, userId, account: address }, need, until)

        const again = yield* reservations.reserve({ holder: first, userId, account: address }, need, until)
        const other = yield* reservations.reserve({ holder: second, userId, account: address }, [
          { asset: "USDC", amount: 50_000_000n }
        ], until)

        assert.deepStrictEqual([again, other], [{ _tag: "Held" }, {
          _tag: "Short",
          asset: "USDC",
          available: 40_000_000n
        }])
      }))

    it.effect("a sale of shares the account doesn't hold: short of the stock", () =>
      Effect.gen(function*() {
        const accounts = yield* TestAccounts
        const { address, userId } = yield* accounts.make()
        const intentId = yield* accounts.intent(userId)

        const short = yield* (yield* Reservations).reserve({ holder: intentId, userId, account: address }, [
          { asset: "NVDA", amount: 1n }
        ], DateTime.add(yield* DateTime.now, { minutes: 10 }))

        assert.deepStrictEqual(short, { _tag: "Short", asset: "NVDA", available: 0n })
      }))

    it.effect("a withdrawal you signed, forced past an agent's hold: held, and the next agent's buy short", () =>
      Effect.gen(function*() {
        const accounts = yield* TestAccounts
        const reservations = yield* Reservations
        const { address, userId } = yield* accounts.make()
        yield* (yield* Devnet).fund(address, "USDC", 100_000_000n)
        const [agentBuy, nextBuy] = [yield* accounts.intent(userId), yield* accounts.intent(userId)]
        const request = typeid("signing").toString() as SigningRequestId
        const until = DateTime.add(yield* DateTime.now, { minutes: 10 })
        yield* reservations.reserve({ holder: agentBuy, userId, account: address }, [
          { asset: "USDC", amount: 70_000_000n }
        ], until)

        const withdrawal = yield* reservations.reserve(
          { holder: request, userId, account: address },
          [
            { asset: "USDC", amount: 50_000_000n }
          ],
          until,
          { force: true }
        )
        const next = yield* reservations.reserve({ holder: nextBuy, userId, account: address }, [
          { asset: "USDC", amount: 1_000_000n }
        ], until)

        assert.deepStrictEqual([withdrawal, next], [{ _tag: "Held" }, { _tag: "Short", asset: "USDC", available: 0n }])
      }))

    it.effect("a signing request's hold, released: its events name the request", () =>
      Effect.gen(function*() {
        const accounts = yield* TestAccounts
        const reservations = yield* Reservations
        const { address, userId } = yield* accounts.make()
        yield* (yield* Devnet).fund(address, "USDC", 100_000_000n)
        const request = typeid("signing").toString() as SigningRequestId
        yield* reservations.reserve({ holder: request, userId, account: address }, [
          { asset: "USDC", amount: 20_000_000n }
        ], DateTime.add(yield* DateTime.now, { minutes: 10 }))

        yield* reservations.release(request)
        const events = yield* (yield* EventLog).read({
          userId,
          types: ["ReservationHeld", "ReservationReleased"],
          limit: 10
        })

        assert.deepStrictEqual(events.map((envelope) => envelope.event), [
          { _tag: "ReservationHeld", signingRequestId: request, asset: "USDC", amount: 20_000_000n },
          { _tag: "ReservationReleased", signingRequestId: request, asset: "USDC", amount: 20_000_000n }
        ])
      }))
  })
})
