import { deploymentOf } from "@bluechip/chain/ChainDeployment"
import { catalogInit, packCatalog } from "@bluechip/chain/policies/CatalogConfig"
import { assert, describe, it } from "@effect/vitest"
import { concat, encodePacked, slice } from "viem"
import { NVDA_SOURCE, wideDeployment } from "../../fixtures/Deployments.ts"

const assetOf = (init: ReturnType<typeof catalogInit>, symbol: string) =>
  init.assets.find((asset) => asset.symbol === symbol)!

describe("catalogInit", () => {
  it("Base: 6-decimal USDC, 8-decimal stocks on 8-decimal Chainlink feeds", () => {
    const init = catalogInit(deploymentOf("base"))
    const nvda = assetOf(init, "NVDA")

    assert.deepStrictEqual(
      {
        cashDecimals: init.cashDecimals,
        decimals: nvda.decimals,
        kind: nvda.price.kind,
        feed: nvda.price.feedDecimals
      },
      { cashDecimals: 6, decimals: 8, kind: 1, feed: 8 }
    )
  })

  it("a stock priced by a source: SOURCE with its address, no feed decimals", () => {
    const nvda = assetOf(catalogInit(wideDeployment), "NVDA")

    assert.deepStrictEqual(nvda.price, { kind: 2, marketHours: 1, source: NVDA_SOURCE, feedDecimals: 0 })
  })

  it("an 18-decimal chain: its cash's, stocks' and feeds' decimals", () => {
    const init = catalogInit(wideDeployment)
    const aapl = assetOf(init, "AAPL")

    assert.deepStrictEqual(
      { cashDecimals: init.cashDecimals, decimals: aapl.decimals, feed: aapl.price.feedDecimals },
      { cashDecimals: 18, decimals: 18, feed: 18 }
    )
  })
})

describe("packCatalog", () => {
  it("packs the cash's decimals and each asset's decimals and price as the catalog lists them", () => {
    const init = catalogInit(wideDeployment)
    const index = init.assets.findIndex((asset) => asset.symbol === "NVDA")
    const nvda = init.assets[index]!

    const packed = packCatalog(init)

    // The header's cash decimals at byte 23; an asset's 44 bytes after the 71-byte header.
    assert.strictEqual(slice(packed, 23, 24), "0x12")
    assert.strictEqual(
      slice(packed, 71 + index * 44, 71 + (index + 1) * 44),
      concat([
        encodePacked(["address", "uint8"], [nvda.token, 18]),
        encodePacked(["uint8", "uint8", "address", "uint8"], [2, 1, NVDA_SOURCE, 0])
      ]).toLowerCase()
    )
  })
})
