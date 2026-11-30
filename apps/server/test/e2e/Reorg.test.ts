import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import { Devnet } from "@bluechip/devnet/Devnet"
import { transfer } from "@bluechip/devnet/Tokens"
import type { Address } from "@bluechip/domain/Ids"
import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { generatePrivateKey, privateKeyToAddress } from "viem/accounts"
import { ChainFacts } from "../../src/modules/chainwatch/ChainFacts.ts"
import { Reconciliation } from "../../src/modules/ledger/Reconciliation.ts"
import { EventLog } from "../../src/platform/eventlog/EventLog.ts"
import { TestServerIsolated } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

// A devnet of the file's own: a reorganisation must never touch the worker's shared chain.
layer(TestUsers.layer.pipe(Layer.provideMerge(TestServerIsolated("cluster_e2e_reorg"))), {
  excludeTestServices: true,
  timeout: "120 seconds"
})("a reorganisation", (it) => {
  describe("Reconciliation.check", () => {
    it.effect("a booked $40 deposit whose block is orphaned: unbooked, and nothing unexplained", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        const deployment = yield* ChainDeployment
        const facts = yield* ChainFacts
        const reconciliation = yield* Reconciliation
        const user = yield* (yield* TestUsers).make
        const outsider = privateKeyToAddress(generatePrivateKey())
        yield* devnet.fund(outsider, "USDC", 40_000_000n)
        const sent = yield* transfer(devnet.anvil, deployment, {
          token: "USDC",
          from: outsider,
          to: user.account,
          amount: 40_000_000n
        })
        const log = sent.logs.find((entry) => entry.address.toLowerCase() === deployment.usdc.toLowerCase())!
        const landing = {
          blockNumber: sent.blockNumber,
          blockHash: sent.blockHash,
          txHash: sent.transactionHash,
          logIndex: log.logIndex
        }
        yield* facts.transferIn({
          ...landing,
          from: outsider as Address,
          to: user.account as Address,
          amount: 40_000_000n
        })
        yield* reconciliation.check({ userId: user.id })

        // The watch sees the log removed and reverts its fact; here the test does what it would.
        yield* devnet.anvil.request("anvil_reorg", [1, []])
        yield* facts.revert(landing, user.account as Address)
        yield* reconciliation.check({ userId: user.id })
        const transfers = yield* user.client.transfers.list({ query: {} })
        const unexplained = yield* (yield* EventLog).read({ userId: user.id, types: ["BalanceUnexplained"], limit: 10 })

        assert.deepStrictEqual(transfers.items.map((item) => [item.kind, item.amount, item.status]), [
          ["deposit", 40_000_000n, "failed"]
        ])
        assert.deepStrictEqual(unexplained, [])
      }))
  })
})
