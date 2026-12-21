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
import { TestServer } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

layer(TestUsers.layer.pipe(Layer.provideMerge(TestServer("cluster_e2e_portfolio"))), { timeout: "60 seconds" })(
  "portfolio",
  (it) => {
    describe("GET /api/portfolio/history", () => {
      it.effect("$40 deposited: the value now carries it as put in, so it isn't a gain", () =>
        Effect.gen(function*() {
          const devnet = yield* Devnet
          const deployment = yield* ChainDeployment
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
          yield* (yield* ChainFacts).transferIn({
            blockNumber: sent.blockNumber,
            blockHash: sent.blockHash,
            txHash: sent.transactionHash,
            logIndex: log.logIndex,
            from: outsider as Address,
            to: user.account as Address,
            amount: 40_000_000n
          })
          yield* (yield* Reconciliation).check({ userId: user.id })

          const history = yield* user.client.portfolio.history()

          assert.deepStrictEqual(
            history.map((point) => ({ value: point.value, deposited: point.deposited })),
            [{ value: 40_000_000n, deposited: 40_000_000n }]
          )
        }))
    })
  }
)
