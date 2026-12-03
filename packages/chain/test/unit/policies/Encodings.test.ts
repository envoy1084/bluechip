import { AGENT_INIT_ABI, encodeAgentInit, packAgentConfig } from "@bluechip/chain/policies/AgentConfig"
import { CATALOG_INIT_ABI, encodeCatalogInit, packCatalog } from "@bluechip/chain/policies/CatalogConfig"
import { configPointer } from "@bluechip/chain/policies/ConfigStore"
import { slipstreamVenue } from "@bluechip/chain/policies/Deployed"
import { assert, describe, it } from "@effect/vitest"
import { type Address, decodeAbiParameters, type Hex, isAddressEqual } from "viem"
import encodings from "../../../../../contracts/test/encodings.json" with { type: "json" }

// Written by `contracts/test/unit/Encodings.t.sol` from the contracts' own packing, at their deployed addresses.
type Case = { readonly initData: Hex; readonly packed: Hex; readonly pointer: Address }
const cases = (group: Record<string, Case>) => Object.entries(group).map(([name, entry]) => ({ name, ...entry }))
const catalogs = cases(encodings.catalogs as Record<string, Case>)
const agents = cases(encodings.agents as Record<string, Case>)

// The decoded catalog, with each venue's opacity as its adapter says (only Aerodrome's reads every hop), the decimals
// `Catalog.pack` reads from Base's stand-ins (USDC's 6, the stocks' 8 and their feeds' 8) and the fee's recipient.
const catalogOf = (initData: Hex) => {
  const [init] = decodeAbiParameters(CATALOG_INIT_ABI, initData)
  const withDecimals = <P extends { readonly kind: number }>(price: P) => ({
    ...price,
    feedDecimals: price.kind === 1 ? 8 : 0
  })
  return {
    ...init,
    // `Encodings.t.sol` publishes as Base.
    chainId: 8453,
    cashDecimals: 6,
    cashPrice: withDecimals(init.cashPrice),
    assets: init.assets.map((asset) => ({ ...asset, decimals: 8, price: withDecimals(asset.price) })),
    venues: init.venues.map((venue) => ({ ...venue, opaque: !isAddressEqual(venue.adapter, slipstreamVenue) })),
    // `BpsFee`'s recipient, which `Catalog.pack` asks it for: its settings' first word.
    fee: { ...init.fee, recipient: decodeAbiParameters([{ type: "address" }], init.fee.settings)[0] }
  }
}

const agentOf = (initData: Hex) => {
  const [init] = decodeAbiParameters(AGENT_INIT_ABI, initData)
  return { ...init, scope: init.scope === 0 ? (0 as const) : (1 as const) }
}

describe("packCatalog", () => {
  it.each(catalogs)("$name: the bytes Catalog.pack stores", ({ initData, packed }) => {
    assert.strictEqual(packCatalog(catalogOf(initData)), packed)
  })
})

describe("encodeCatalogInit", () => {
  it.each(catalogs)("$name: the bytes Catalogs.publish takes", ({ initData }) => {
    assert.strictEqual(encodeCatalogInit(catalogOf(initData)), initData)
  })
})

describe("packAgentConfig", () => {
  it.each(agents)("$name: the bytes AgentConfig.pack stores", ({ initData, packed }) => {
    assert.strictEqual(packAgentConfig(agentOf(initData)), packed)
  })
})

describe("encodeAgentInit", () => {
  it.each(agents)("$name: the bytes the owner signs", ({ initData }) => {
    assert.strictEqual(encodeAgentInit(agentOf(initData)), initData)
  })
})

describe("configPointer", () => {
  it.each(catalogs)("$name: where Catalogs stores the catalog", ({ packed, pointer }) => {
    assert.strictEqual(configPointer(encodings.catalogsAddress as Address, packed), pointer)
  })

  it.each(agents)("$name: where AgentConfigs stores the configuration", ({ packed, pointer }) => {
    assert.strictEqual(configPointer(encodings.agentConfigs as Address, packed), pointer)
  })
})
