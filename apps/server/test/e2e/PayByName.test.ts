import { Devnet } from "@bluechip/devnet/Devnet"
import { InvalidRequest, NotFound } from "@bluechip/domain/Errors"
import { Address, RequestId } from "@bluechip/domain/Ids"
import { Usdc } from "@bluechip/domain/market/Units"
import { Recipient } from "@bluechip/domain/names/Recipient"
import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { getAddress } from "viem"
import { RecordedModel } from "../utils/RecordedModel.ts"
import { TestAssistant } from "../utils/TestAssistant.ts"
import { TestServer } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

// Names here are bluechip's own, in memory (no Namespace key, no ENS RPC): each test claims handles of its own.
const recorded = RecordedModel.layer

layer(
  Layer.mergeAll(TestUsers.layer, TestAssistant.layer, recorded).pipe(
    Layer.provideMerge(TestServer("cluster_e2e_pay_by_name", { models: recorded }))
  ),
  { excludeTestServices: true, timeout: "60 seconds" }
)("paying by name", (it) => {
  describe("GET /api/names/resolve", () => {
    it.effect("a bluechip handle, bare: its account, as on Base", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const [payer, payee] = [yield* users.make, yield* users.make]
        const handle = `payee${crypto.randomUUID().slice(0, 8)}`
        yield* payee.client.names.claim({ payload: { requestId: RequestId.make(crypto.randomUUID()), handle } })

        const resolved = yield* payer.client.names.resolve({ query: { name: handle } })

        assert.deepStrictEqual(
          resolved,
          new Recipient({
            name: `${handle}.bchip.eth`,
            address: Address.make(getAddress(payee.account)),
            source: "base",
            bluechip: true
          })
        )
      }))

    it.effect("404: a name with no address", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make

        const refused = yield* user.client.names.resolve({ query: { name: "nobody-here.eth" } }).pipe(Effect.flip)

        assert.deepStrictEqual(refused, new NotFound({ resource: "name", id: "nobody-here.eth" }))
      }))
  })

  describe("POST /api/names/lookup", () => {
    it.effect("an account with a name and one without: the name, and null", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const [viewer, named, unnamed] = [yield* users.make, yield* users.make, yield* users.make]
        const handle = `seen${crypto.randomUUID().slice(0, 8)}`
        yield* named.client.names.claim({ payload: { requestId: RequestId.make(crypto.randomUUID()), handle } })

        const found = yield* viewer.client.names.lookup({
          payload: { addresses: [Address.make(named.account), Address.make(unnamed.account)] }
        })

        assert.deepStrictEqual(found.names, {
          [named.account.toLowerCase()]: `${handle}.bchip.eth`,
          [unnamed.account.toLowerCase()]: null
        })
      }))
  })

  describe("POST /api/withdrawals", () => {
    it.effect("to a handle: the address the server resolved is what's signed, with the name beside it", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const [payer, payee] = [yield* users.make, yield* users.make]
        const handle = `paid${crypto.randomUUID().slice(0, 8)}`
        yield* payee.client.names.claim({ payload: { requestId: RequestId.make(crypto.randomUUID()), handle } })
        yield* (yield* Devnet).fund(payer.account, "USDC", 20_000_000n)

        const request = yield* payer.client.transfers.prepareWithdrawal({
          payload: { requestId: RequestId.make(crypto.randomUUID()), to: handle, amount: Usdc.make(5_000_000n) }
        })

        assert.deepStrictEqual(request.withdrawal, {
          amount: Usdc.make(5_000_000n),
          to: Address.make(getAddress(payee.account)),
          toName: `${handle}.bchip.eth`
        })
      }))

    it.effect("400: a name with no address", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make

        const refused = yield* user.client.transfers.prepareWithdrawal({
          payload: {
            requestId: RequestId.make(crypto.randomUUID()),
            to: "nobody-here.eth",
            amount: Usdc.make(1_000_000n)
          }
        }).pipe(Effect.flip)

        assert.deepStrictEqual(refused, new InvalidRequest({ field: "to", problem: "invalid" }))
      }))
  })

  describe("POST /api/assistant/run: proposeWithdrawal", () => {
    it.effect("send $20 to a handle: a withdrawal card with its account, nothing sent", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const [user, payee] = [yield* users.make, yield* users.make]
        const handle = `card${crypto.randomUUID().slice(0, 8)}`
        yield* payee.client.names.claim({ payload: { requestId: RequestId.make(crypto.randomUUID()), handle } })
        const to = `Send $20 to ${handle}`
        yield* (yield* RecordedModel).record({
          to,
          rounds: [[{ call: "proposeWithdrawal", params: { to: handle, dollars: 20 } }], [{ text: "Review it." }]]
        })
        const assistant = yield* TestAssistant
        const conversation = yield* assistant.start(user)

        const run = yield* assistant.ask(user, conversation.id, to)
        const card = run.cards.find((card) => card._tag === "Withdrawal")

        assert.deepStrictEqual(card?._tag === "Withdrawal" && [card.recipient, card.amount], [
          new Recipient({
            name: `${handle}.bchip.eth`,
            address: Address.make(getAddress(payee.account)),
            source: "base",
            bluechip: true
          }),
          Usdc.make(20_000_000n)
        ])
      }))
  })
})
