import { GasSetting } from "@bluechip/domain/gas/GasSetting"
import { GetGasSetting, GetIntentRoute } from "@bluechip/domain/tools/AccountTools"
import { Candidate, Route, RouteLeg, RoutePlan } from "@bluechip/domain/trading/Route"
import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"

describe("getIntentRoute", () => {
  it("a buy through the pool, Kyber not considered: the route, why, and each candidate", () => {
    const leg = new RouteLeg({ venue: "single", path: ["USDC", "NVDA"], amountIn: 20_000_000n, quotedOut: 1_000n })
    const plan = new RoutePlan({
      route: new Route({
        tokenIn: "USDC",
        tokenOut: "NVDA",
        amountIn: 20_000_000n,
        legs: [leg],
        quotedOut: 1_000n,
        minOut: 995n,
        deadline: DateTime.makeUnsafe("2026-11-30T15:00:00Z")
      }),
      candidates: [
        new Candidate({ legs: [leg], quotedOut: 1_000n, gasCost: 3n, rejected: null }),
        new Candidate({
          legs: [new RouteLeg({ venue: "kyber", path: ["USDC", "NVDA"], amountIn: 20_000_000n, quotedOut: 0n })],
          quotedOut: 0n,
          gasCost: 0n,
          rejected: "timedOut"
        })
      ],
      chosen: 0,
      choice: "onlyCandidate",
      fee: null
    })

    assert.strictEqual(
      (GetIntentRoute.toModelOutput!(plan) as never as Array<{ readonly text: string }>).map((part) => part.text)
        .join("\n"),
      "Sent through single (USDC to NVDA), because it was the only one quoted; it accepts at least 995 out of 1000 " +
        "quoted.\nsingle: 997 after gas\nkyber: not considered (timedOut)"
    )
  })
})

describe("getGasSetting", () => {
  it("sponsored first, $0.40 of $2 used", () => {
    const setting = new GasSetting({
      mode: "sponsoredFirst",
      modes: ["sponsoredFirst", "usdcOnly", "sponsoredOnly"],
      sponsored: { usedUsd: 0.4, limitUsd: 2, resetsAt: DateTime.makeUnsafe("2026-12-01T00:00:00Z") }
    })

    assert.strictEqual(
      (GetGasSetting.toModelOutput!(setting) as never as Array<{ readonly text: string }>).map((part) => part.text)
        .join("\n"),
      "Gas: sponsored while the month's budget lasts, then paid in USDC.\nSponsored this month: $0.40 of $2.00."
    )
  })
})
