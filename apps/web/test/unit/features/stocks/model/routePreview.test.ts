import { Price } from "@bluechip/domain/market/Units"
import { Candidate, Route, RouteLeg, type RoutePlan } from "@bluechip/domain/trading/Route"
import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import { routePreview } from "../../../../../src/features/stocks/model/routePreview.ts"

const price = Price.make(BigInt(15_000_000_000))
const deadline = DateTime.makeUnsafe("2026-11-30T10:02:00Z")

// $150 into Nvidia through WETH; its gas is 0.0004 shares ($0.06 at $150).
const leg = new RouteLeg({
  venue: "paths",
  path: ["USDC", "WETH", "NVDA"],
  amountIn: BigInt(150_000_000),
  quotedOut: BigInt(99_800_000)
})
const plan: Pick<RoutePlan, "candidates" | "chosen" | "choice" | "route"> = {
  route: new Route({
    tokenIn: "USDC",
    tokenOut: "NVDA",
    amountIn: BigInt(150_000_000),
    legs: [leg],
    quotedOut: BigInt(99_800_000),
    minOut: BigInt(99_300_000),
    deadline
  }),
  candidates: [new Candidate({ legs: [leg], quotedOut: BigInt(99_800_000), gasCost: BigInt(40_000), rejected: null })],
  chosen: 0,
  choice: "mostAfterGas"
}

describe("routePreview", () => {
  it("a buy, sponsored", () => {
    assert.deepStrictEqual(
      routePreview(plan, { side: "buy", price }, { mode: "sponsoredFirst", sponsoredLeft: true }),
      {
        route: "Through WETH",
        why: "It brought the most after gas.",
        gas: "About $0.06, paid by bluechip",
        waits: false
      }
    )
  })

  it("a buy after the month's sponsored gas: from your cash", () => {
    assert.deepStrictEqual(
      routePreview(plan, { side: "buy", price }, { mode: "sponsoredFirst", sponsoredLeft: false }).gas,
      "About $0.06, paid from your cash"
    )
  })

  it("sponsored only, with none left: it waits", () => {
    assert.deepStrictEqual(
      routePreview(plan, { side: "buy", price }, { mode: "sponsoredOnly", sponsoredLeft: false }),
      {
        route: "Through WETH",
        why: "It brought the most after gas.",
        gas: "About $0.06, once sponsored gas is back",
        waits: true
      }
    )
  })

  it("a sale: its gas is already dollars", () => {
    assert.deepStrictEqual(
      routePreview(plan, { side: "sell", price }, { mode: "usdcOnly", sponsoredLeft: true }).gas,
      "About $0.04, paid from your cash"
    )
  })

  it("gas under a cent", () => {
    const cheap = { ...plan, candidates: [new Candidate({ ...plan.candidates[0]!, gasCost: BigInt(5_000) })] }
    assert.deepStrictEqual(routePreview(cheap, { side: "sell", price }, null).gas, "Under $0.01")
  })

  it("the gas setting not known yet: who pays is left out", () => {
    assert.deepStrictEqual(routePreview(plan, { side: "buy", price }, null).gas, "About $0.06")
  })
})
