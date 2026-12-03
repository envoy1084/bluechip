import { Usdc } from "@bluechip/domain/market/Units"
import { breakEven, buyOf, feeOn, legFees, payingSide, routedAmounts, savingsOf } from "@bluechip/domain/trading/Fees"
import { assert, describe, it } from "@effect/vitest"

describe("feeOn", () => {
  it.each(
    [
      { name: "30 bps of $1,000", amount: 1_000_000_000n, bps: 30, expected: 3_000_000n },
      { name: "5 bps of $5, the smallest trade", amount: 5_000_000n, bps: 5, expected: 2_500n },
      { name: "rounded down: 30 bps of $0.000333", amount: 333n, bps: 30, expected: 0n },
      { name: "a rate of 0", amount: 1_000_000_000n, bps: 0, expected: 0n }
    ] as const
  )("$name", ({ amount, bps, expected }) => {
    assert.strictEqual<bigint>(feeOn(Usdc.make(amount), bps), expected)
  })
})

describe("buyOf", () => {
  it.each(
    [
      { name: "$100 at 30 bps", total: 100_000_000n, bps: 30, expected: { amountIn: 99_700_898n, fee: 299_102n } },
      { name: "$100 at 5 bps", total: 100_000_000n, bps: 5, expected: { amountIn: 99_950_025n, fee: 49_975n } },
      {
        name: "at 0 bps: all of it bought",
        total: 100_000_000n,
        bps: 0,
        expected: { amountIn: 100_000_000n, fee: 0n }
      },
      { name: "$0.0003: too small to pay", total: 300n, bps: 30, expected: { amountIn: 300n, fee: 0n } }
    ] as const
  )("$name", ({ bps, expected, total }) => {
    assert.deepStrictEqual<unknown>(buyOf(Usdc.make(total), bps), expected)
  })

  it("never charges more than the rate of what it buys with", () => {
    const { amountIn, fee } = buyOf(Usdc.make(123_456_789n), 30)

    assert.isTrue(fee <= feeOn(amountIn, 30) && amountIn + fee === 123_456_789n)
  })
})

describe("payingSide", () => {
  it.each(
    [
      { name: "a buy alone", legs: [{ side: "buy", usdc: 50_000_000n }], expected: "buy" },
      { name: "a sale alone", legs: [{ side: "sell", usdc: 50_000_000n }], expected: "sell" },
      { name: "a switch alone: it sells", legs: [{ side: "switch", usdc: 50_000_000n }], expected: "sell" },
      {
        name: "more bought than sold",
        legs: [{ side: "buy", usdc: 80_000_000n }, { side: "sell", usdc: 50_000_000n }],
        expected: "buy"
      },
      {
        name: "more sold than bought, a switch among the sales",
        legs: [{ side: "buy", usdc: 40_000_000n }, { side: "sell", usdc: 30_000_000n }, {
          side: "switch",
          usdc: 20_000_000n
        }],
        expected: "sell"
      },
      {
        name: "a tie: the buys",
        legs: [{ side: "buy", usdc: 50_000_000n }, { side: "sell", usdc: 50_000_000n }],
        expected: "buy"
      }
    ] as const
  )("$name", ({ expected, legs }) => {
    assert.strictEqual(payingSide(legs.map((leg) => ({ side: leg.side, usdc: Usdc.make(leg.usdc) }))), expected)
  })
})

describe("savingsOf", () => {
  it.each(
    [
      { name: "$10,000 a month on Plus: $6 ahead", traded: 10_000_000_000n, expected: 6_000_000n },
      { name: "$6,000 a month on Plus: even", traded: 6_000_000_000n, expected: 0n },
      { name: "$1,000 a month on Plus: $7.50 behind", traded: 1_000_000_000n, expected: -7_500_000n }
    ] as const
  )("$name", ({ expected, traded }) => {
    assert.strictEqual(
      savingsOf(Usdc.make(traded), { fromBps: 30, toBps: 15, monthly: Usdc.make(9_000_000n) }),
      expected
    )
  })
})

describe("breakEven", () => {
  it.each(
    [
      { name: "Plus over Free", plan: { fromBps: 30, toBps: 15, monthly: 9_000_000n }, expected: 6_000_000_000n },
      { name: "Pro over Plus", plan: { fromBps: 15, toBps: 5, monthly: 29_000_000n }, expected: 29_000_000_000n },
      {
        name: "rounded up to the cent",
        plan: { fromBps: 30, toBps: 23, monthly: 1_000_000n },
        expected: 1_428_580_000n
      },
      { name: "a rate no lower: never", plan: { fromBps: 15, toBps: 15, monthly: 9_000_000n }, expected: null }
    ] as const
  )("$name", ({ expected, plan }) => {
    assert.strictEqual<bigint | null>(breakEven({ ...plan, monthly: Usdc.make(plan.monthly) }), expected)
  })
})

describe("routedAmounts", () => {
  it.each(
    [
      {
        name: "a buy alone: its amount less its fee",
        legs: [{ side: "buy", value: 100_000_000n }],
        expected: [99_700_898n]
      },
      {
        name: "a sale alone: its shares",
        legs: [{ side: "sell", value: 100_000_000n }],
        expected: [undefined]
      },
      {
        name: "a buy smaller than a sale: all of it bought",
        legs: [{ side: "buy", value: 40_000_000n }, { side: "sell", value: 100_000_000n }],
        expected: [40_000_000n, undefined]
      }
    ] as const
  )("$name", ({ expected, legs }) => {
    assert.deepStrictEqual<unknown>(
      routedAmounts(legs.map((leg) => ({ side: leg.side, value: Usdc.make(leg.value) })), 30),
      expected
    )
  })
})

describe("legFees", () => {
  it.each(
    [
      {
        name: "a buy: from its amount",
        legs: [{ side: "buy", value: 100_000_000n, minOut: 0n }],
        expected: [299_102n]
      },
      {
        name: "a sale: on its minimum out",
        legs: [{ side: "sell", value: 100_000_000n, minOut: 99_000_000n }],
        expected: [297_000n]
      },
      {
        name: "a switch: on its value",
        legs: [{ side: "switch", value: 100_000_000n, minOut: 0n }],
        expected: [300_000n]
      },
      {
        name: "two buys and a smaller sale: each buy pays, the sale nothing",
        legs: [
          { side: "buy", value: 60_000_000n, minOut: 0n },
          { side: "buy", value: 40_000_000n, minOut: 0n },
          { side: "sell", value: 50_000_000n, minOut: 49_500_000n }
        ],
        expected: [179_461n, 119_641n, 0n]
      },
      {
        name: "a rate of 0: nothing",
        legs: [{ side: "buy", value: 100_000_000n, minOut: 0n }],
        bps: 0,
        expected: [0n]
      }
    ] as const
  )("$name", ({ expected, legs, ...rest }) => {
    const bps = "bps" in rest ? rest.bps : 30
    assert.deepStrictEqual<unknown>(
      legFees(
        legs.map((leg) => ({ side: leg.side, value: Usdc.make(leg.value), minOut: Usdc.make(leg.minOut) })),
        bps
      ),
      expected
    )
  })
})
