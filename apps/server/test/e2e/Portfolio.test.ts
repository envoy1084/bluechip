import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import { Devnet } from "@bluechip/devnet/Devnet"
import { transfer } from "@bluechip/devnet/Tokens"
import type { Address } from "@bluechip/domain/Ids"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import { assert, describe, layer } from "@effect/vitest"
import { eq } from "drizzle-orm"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { generatePrivateKey, privateKeyToAddress } from "viem/accounts"
import { ChainFacts } from "../../src/modules/chainwatch/ChainFacts.ts"
import { Ledger } from "../../src/modules/ledger/Ledger.ts"
import { Reconciliation } from "../../src/modules/ledger/Reconciliation.ts"
import { pnlDaily } from "../../src/modules/ledger/tables.ts"
import { MarketPrices } from "../../src/modules/market/MarketPrices.ts"
import { Database } from "../../src/platform/db/Database.ts"
import { TestServer } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

layer(TestUsers.layer.pipe(Layer.provideMerge(TestServer("cluster_e2e_portfolio"))), {
  excludeTestServices: true, // Deposits are dated by their block, on the devnet's real clock.
  timeout: "60 seconds"
})(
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

    describe("Ledger.measure", () => {
      it.effect("a stock with no price this hour: its unrealised profit kept, not measured at nothing", () =>
        Effect.gen(function*() {
          const db = yield* Database
          const user = yield* (yield* TestUsers).make
          const row = {
            userId: user.id as `user_${string}`,
            day: DateTime.formatIso(yield* DateTime.now).slice(0, 10),
            symbol: "AAPL",
            agentId: null,
            realised: 0n,
            unrealised: 500_000_000n,
            fees: 0n,
            slippage: 0n,
            gasWei: 0n,
            trades: 0
          }
          yield* db.insert(pnlDaily).values(row)
          const nvda = (yield* (yield* MarketPrices).prices).get("NVDA" as StockSymbol)!

          yield* (yield* Ledger).measure(new Map([["NVDA" as StockSymbol, nvda]]))
          const kept = yield* db.select({ unrealised: pnlDaily.unrealised }).from(pnlDaily)
            .where(eq(pnlDaily.userId, user.id as `user_${string}`))

          assert.deepStrictEqual(kept, [{ unrealised: 500_000_000n }])
        }))
    })
  }
)
