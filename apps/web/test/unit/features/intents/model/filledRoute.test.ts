import { Shares, Usdc } from "@bluechip/domain/market/Units"
import { Candidate, Route, RouteLeg, RoutePlan, SentRoute } from "@bluechip/domain/trading/Route"
import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import { filledRoute } from "../../../../../src/features/intents/model/filledRoute.ts"

const deadline = DateTime.makeUnsafe("2026-11-30T10:02:00Z")

// $150 into Nvidia, split 60/40 between the pool and KyberSwap.
const legs = [
  new RouteLeg({
    venue: "single",
    path: ["USDC", "NVDA"],
    amountIn: BigInt(90_000_000),
    quotedOut: BigInt(59_000_000)
  }),
  new RouteLeg({ venue: "kyber", path: ["USDC", "NVDA"], amountIn: BigInt(60_000_000), quotedOut: BigInt(39_400_000) })
]
const buyPlan = new RoutePlan({
  route: new Route({
    tokenIn: "USDC",
    tokenOut: "NVDA",
    amountIn: BigInt(150_000_000),
    legs,
    quotedOut: BigInt(98_400_000),
    minOut: BigInt(97_908_000),
    deadline
  }),
  candidates: [new Candidate({ legs, quotedOut: BigInt(98_400_000), gasCost: BigInt(40_000), rejected: null })],
  chosen: 0,
  choice: "mostAfterGas",
  fee: null
})
const trade = { shares: Shares.make(BigInt(98_350_000)), usdc: Usdc.make(BigInt(150_000_000)) }

describe("filledRoute", () => {
  it("a buy, its gas sponsored", () => {
    assert.deepStrictEqual(
      filledRoute(new SentRoute({ plan: buyPlan, gas: { usd: 0.0342, payer: "sponsored" } }), trade),
      {
        venues: [
          { name: "Aerodrome pool", mark: "aerodrome", share: 60, path: ["USDC", "NVDA"] },
          { name: "KyberSwap", mark: "kyberSwap", share: 40, path: ["USDC", "NVDA"] }
        ],
        arrived: "0.9835 shares",
        gas: "$0.03",
        gasPaidBy: "sponsored"
      }
    )
  })

  it("a sale: what arrived is cash", () => {
    const sale = new RoutePlan({
      ...buyPlan,
      route: new Route({ ...buyPlan.route, tokenIn: "NVDA", tokenOut: "USDC", minOut: BigInt(149_250_000) })
    })
    const result = filledRoute(new SentRoute({ plan: sale, gas: { usd: 0.05, payer: "usdc" } }), trade)

    assert.deepStrictEqual([result.arrived, result.gas, result.gasPaidBy], [
      "$150.00",
      "$0.05",
      "usdc"
    ])
  })

  it("gas under a cent", () => {
    assert.strictEqual(
      filledRoute(new SentRoute({ plan: buyPlan, gas: { usd: 0.004, payer: "sponsored" } }), trade).gas,
      "Under $0.01"
    )
  })

  it("bluechip's fee: its rate and what it took", () => {
    const paid = new RoutePlan({ ...buyPlan, fee: { bps: 30, usdc: Usdc.make(BigInt(448_654)) } })

    assert.strictEqual(filledRoute(new SentRoute({ plan: paid, gas: null }), trade).fee, "0.30%, $0.45")
  })

  it("a fee of nothing (the other side of a plan paid it): no fee", () => {
    const unpaid = new RoutePlan({ ...buyPlan, fee: { bps: 30, usdc: Usdc.make(BigInt(0)) } })

    assert.isFalse("fee" in filledRoute(new SentRoute({ plan: unpaid, gas: null }), trade))
  })

  it("gas not counted yet: no gas", () => {
    const result = filledRoute(new SentRoute({ plan: buyPlan, gas: null }), trade)

    assert.deepStrictEqual(["gas" in result, "gasPaidBy" in result], [false, false])
  })
})
