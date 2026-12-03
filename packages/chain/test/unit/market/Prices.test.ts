import { priceSourceAbi } from "@bluechip/chain/Abis"
import { deploymentOf } from "@bluechip/chain/ChainDeployment"
import { feedPriceOf, priceUpdateCalls, sourcedStocks } from "@bluechip/chain/market/Prices"
import { assert, describe, it } from "@effect/vitest"
import { decodeFunctionData } from "viem"
import { NVDA_SOURCE, wideDeployment } from "../../fixtures/Deployments.ts"

const base = deploymentOf("base")
const stockOf = (deployment: typeof base, symbol: string) => deployment.stocks.find((stock) => stock.symbol === symbol)!
const UPDATED_AT = 1_796_137_200n

describe("feedPriceOf", () => {
  it("an 8-decimal Chainlink feed: its answer as it is", () => {
    const stock = stockOf(base, "TSLA")

    const price = feedPriceOf(stock, [7n, 41_234_567_890n, 0n, UPDATED_AT, 7n])

    assert.deepStrictEqual(price, {
      stock,
      price: 41_234_567_890n,
      updatedAt: new Date("2026-12-01T15:00:00Z"),
      marketOpen: null
    })
  })

  it("an 18-decimal Chainlink feed: scaled to USD × 1e8, rounded down", () => {
    const stock = stockOf(wideDeployment, "AAPL")

    const price = feedPriceOf(stock, [7n, 412_345_678_909_999_999_999n, 0n, UPDATED_AT, 7n])

    assert.strictEqual(price?.price, 41_234_567_890n)
  })

  it("a price source: USD × 1e18 scaled to USD × 1e8, with its market's state", () => {
    const stock = stockOf(wideDeployment, "NVDA")

    const price = feedPriceOf(stock, [152_040_000_009_000_000_000n, UPDATED_AT, false])

    assert.deepStrictEqual(price, {
      stock,
      price: 15_204_000_000n,
      updatedAt: new Date("2026-12-01T15:00:00Z"),
      marketOpen: false
    })
  })

  it("a feed answering no positive price: none", () => {
    assert.isUndefined(feedPriceOf(stockOf(base, "TSLA"), [7n, -1n, 0n, UPDATED_AT, 7n]))
  })

  it("a source answering 0: none", () => {
    assert.isUndefined(feedPriceOf(stockOf(wideDeployment, "NVDA"), [0n, UPDATED_AT, true]))
  })
})

describe("sourcedStocks", () => {
  it("only the asked stocks a price source prices", () => {
    assert.deepStrictEqual(sourcedStocks(wideDeployment, ["AAPL", "NVDA", "TSLA"]), [
      { symbol: "NVDA", token: stockOf(wideDeployment, "NVDA").token, source: NVDA_SOURCE }
    ])
  })

  it("none on Base, where Chainlink prices every stock", () => {
    assert.deepStrictEqual(sourcedStocks(base, base.stocks.map((stock) => stock.symbol)), [])
  })
})

describe("priceUpdateCalls", () => {
  it("a report for a sourced stock: its source's update, with the report", () => {
    const calls = priceUpdateCalls(wideDeployment, new Map([["NVDA", "0xc0ffee"]]))

    assert.deepStrictEqual(calls.map((call) => call.to), [NVDA_SOURCE])
    assert.deepStrictEqual(decodeFunctionData({ abi: priceSourceAbi, data: calls[0]!.data }), {
      functionName: "update",
      args: ["0xc0ffee"]
    })
  })

  it("a report for a stock Chainlink prices: no call", () => {
    assert.deepStrictEqual(priceUpdateCalls(wideDeployment, new Map([["AAPL", "0xc0ffee"]])), [])
  })

  it("no reports: no calls", () => {
    assert.deepStrictEqual(priceUpdateCalls(wideDeployment, new Map()), [])
  })
})
