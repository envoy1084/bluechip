import { ChainClient } from "@bluechip/chain/ChainClient"
import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import type { Address } from "@bluechip/domain/Ids"
import { assert, describe, layer } from "@effect/vitest"
import * as ConfigProvider from "effect/ConfigProvider"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { Analytics } from "../../../../src/modules/analytics/Analytics.ts"
import { GasBilling } from "../../../../src/modules/gas/GasBilling.ts"
import { GasPolicy } from "../../../../src/modules/gas/GasPolicy.ts"
import { Entitlements } from "../../../../src/modules/plans/Entitlements.ts"
import { Database } from "../../../../src/platform/db/Database.ts"
import { Switches } from "../../../../src/platform/switches/Switches.ts"
import { TestAccounts } from "../../../utils/TestAccounts.ts"
import { TestEventLog } from "../../../utils/TestEventLog.ts"
import { TestHttp } from "../../../utils/TestHttp.ts"

// An operation Alchemy's bundler sponsored, which bluechip worked out at $0.0048 (ETH at $3,000).
const INCLUDED = {
  _tag: "UserOperationIncluded",
  userOpHash: "",
  nonceKey: 0n,
  nonceSequence: 0n,
  success: true,
  actualGasUsed: 300_000n,
  actualGasCost: 0n,
  effectiveGasPrice: 6_000_000n,
  l1Fee: 4_000_000_000n,
  operationBytes: 1_000,
  bundleBytes: 4_000,
  txHash: `0x${"cd".repeat(32)}`,
  blockNumber: 1n
} as const
const SPONSORSHIPS = "GET /api/gasManager/policy/policy_test/sponsorships"

const services = Layer.mergeAll(GasBilling.layer, TestAccounts.layer).pipe(
  Layer.provideMerge(GasPolicy.layer),
  Layer.provideMerge(Layer.mergeAll(Switches.layer, Entitlements.layer)),
  Layer.provide(Layer.mergeAll(
    ChainDeployment.layerFor("local"),
    // Never read here: a hold's price (`maxUsd`) is the only thing that reads the chain.
    Layer.succeed(ChainClient, ChainClient.make("local", "http://127.0.0.1:9"))
  )),
  Layer.provideMerge(Layer.mergeAll(TestEventLog, Analytics.layerNoop, TestHttp.layer))
)

layer(
  services.pipe(
    Layer.provide(
      ConfigProvider.layer(ConfigProvider.fromEnvRecord({
        GAS_SPONSORSHIP: "alchemy-bso",
        ALCHEMY_ACCESS_KEY: "access_test",
        ALCHEMY_GAS_POLICY_ID: "policy_test"
      }))
    )
  )
)("GasBilling", (it) => {
  describe("reconcile", () => {
    it.effect("a mined sponsorship of bluechip's: its bill recorded, close to what bluechip worked out", () =>
      Effect.gen(function*() {
        const accounts = yield* TestAccounts
        const { address, userId } = yield* accounts.make()
        const { hash } = yield* accounts.operation(userId, "sponsored")
        yield* (yield* GasPolicy).record(yield* Database, {
          userId,
          key: hash,
          account: address as Address,
          included: { ...INCLUDED, userOpHash: hash },
          bundle: { gasUsed: 500_000n, operationsGasUsed: 600_000n },
          logs: [],
          ethUsd: 300_000_000_000n
        })
        const http = yield* TestHttp
        yield* http.answer(SPONSORSHIPS, 200, {
          data: {
            before: null,
            after: null,
            sponsorships: [
              {
                uoHash: hash,
                status: "MINED",
                grantedAt: String(DateTime.toEpochMillis(yield* DateTime.now)),
                confirmedTotalUsd: 0.0051
              },
              {
                uoHash: `0x${"ee".repeat(32)}`,
                status: "PENDING",
                grantedAt: String(DateTime.toEpochMillis(yield* DateTime.now)),
                confirmedTotalUsd: null
              }
            ]
          }
        })

        const run = yield* (yield* GasBilling).reconcile
        const asked = (yield* http.requests).map((request) => request.url.searchParams.get("limit"))

        assert.deepStrictEqual([run, asked], [{ billed: 1, drifted: 0 }, ["100"]])
      }))

    it.effect("a bill over a tenth apart from bluechip's cost: counted as drift", () =>
      Effect.gen(function*() {
        const accounts = yield* TestAccounts
        const { address, userId } = yield* accounts.make()
        const { hash } = yield* accounts.operation(userId, "sponsored")
        yield* (yield* GasPolicy).record(yield* Database, {
          userId,
          key: hash,
          account: address as Address,
          included: { ...INCLUDED, userOpHash: hash },
          bundle: { gasUsed: 500_000n, operationsGasUsed: 600_000n },
          logs: [],
          ethUsd: 300_000_000_000n
        })
        yield* (yield* TestHttp).answer(SPONSORSHIPS, 200, {
          data: {
            before: null,
            after: null,
            sponsorships: [{
              uoHash: hash,
              status: "MINED",
              grantedAt: String(DateTime.toEpochMillis(yield* DateTime.now)),
              confirmedTotalUsd: 0.05
            }]
          }
        })

        const run = yield* (yield* GasBilling).reconcile

        assert.deepStrictEqual(run, { billed: 1, drifted: 1 })
      }))

    it.effect("Alchemy not answering: nothing billed, the run carries on", () =>
      Effect.gen(function*() {
        yield* (yield* TestHttp).answer(SPONSORSHIPS, 503, { message: "unavailable" })

        const run = yield* (yield* GasBilling).reconcile

        assert.deepStrictEqual(run, { billed: 0, drifted: 0 })
      }))
  })
})

layer(
  services.pipe(
    Layer.provide(ConfigProvider.layer(ConfigProvider.fromEnvRecord({ GAS_SPONSORSHIP: "alchemy-bso" })))
  )
)("GasBilling without an access key", (it) => {
  it.effect("reconcile: asks Alchemy nothing", () =>
    Effect.gen(function*() {
      const run = yield* (yield* GasBilling).reconcile
      const asked = yield* (yield* TestHttp).requests

      assert.deepStrictEqual([run, asked], [{ billed: 0, drifted: 0 }, []])
    }))
})
