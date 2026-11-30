import { Price } from "@bluechip/domain/market/Units"
import { Candidate, Route, RouteLeg, type RoutePlan } from "@bluechip/domain/trading/Route"
import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import { routePreview } from "../../../src/lib/routePreview.ts"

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
  it("a buy: its gas in shares, valued at the quote's price, paid by bluechip", () => {
    assert.deepStrictEqual(routePreview(plan, { side: "buy", price }), {
      route: "Through WETH",
      why: "It brought the most after gas.",
      gas: "About $0.06, paid by bluechip"
    })
  })

  it("a sale: its gas is already dollars", () => {
    assert.deepStrictEqual(routePreview(plan, { side: "sell", price }).gas, "About $0.04, paid by bluechip")
  })

  it("gas under a cent", () => {
    const cheap = { ...plan, candidates: [new Candidate({ ...plan.candidates[0]!, gasCost: BigInt(5_000) })] }
    assert.deepStrictEqual(routePreview(cheap, { side: "sell", price }).gas, "Under $0.01, paid by bluechip")
  })
})
