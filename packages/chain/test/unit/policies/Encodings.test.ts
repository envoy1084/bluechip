import { configPointer } from "@bluechip/chain/policies/ConfigStore"
import { encodeGuardInit, GUARD_INIT_ABI, packGuardConfig } from "@bluechip/chain/policies/GuardConfig"
import { encodeTradeInit, packTradeConfig, TRADE_INIT_ABI } from "@bluechip/chain/policies/TradeConfig"
import { assert, describe, it } from "@effect/vitest"
import { type Address, decodeAbiParameters, type Hex } from "viem"
import encodings from "../../../../../contracts/test/encodings.json" with { type: "json" }

// Written by `contracts/test/unit/Encodings.t.sol` from the contracts' own packing.
type Case = { readonly initData: Hex; readonly packed: Hex; readonly policy: Address; readonly pointer: Address }
const trades = Object.entries(encodings.trade as Record<string, Case>).map(([name, entry]) => ({ name, ...entry }))
const guards = Object.entries(encodings.guard as Record<string, Case>).map(([name, entry]) => ({ name, ...entry }))

describe("packTradeConfig", () => {
  it.each(trades)("$name: the words TradeConfig.pack stores", ({ initData, packed }) => {
    const [init] = decodeAbiParameters(TRADE_INIT_ABI, initData)

    assert.strictEqual(packTradeConfig(init), packed)
  })
})

describe("encodeTradeInit", () => {
  it.each(trades)("$name: the bytes the owner signs", ({ initData }) => {
    const [init] = decodeAbiParameters(TRADE_INIT_ABI, initData)

    assert.strictEqual(encodeTradeInit(init), initData)
  })
})

describe("packGuardConfig", () => {
  it.each(guards)("$name: the bytes GuardConfig.pack stores", ({ initData, packed }) => {
    const [init] = decodeAbiParameters(GUARD_INIT_ABI, initData)

    assert.strictEqual(packGuardConfig({ ...init, scope: init.scope === 0 ? 0 : 1 }), packed)
  })
})

describe("encodeGuardInit", () => {
  it.each(guards)("$name: the bytes the owner signs", ({ initData }) => {
    const [init] = decodeAbiParameters(GUARD_INIT_ABI, initData)

    assert.strictEqual(encodeGuardInit({ ...init, scope: init.scope === 0 ? 0 : 1 }), initData)
  })
})

describe("configPointer", () => {
  it.each([...trades, ...guards])("$name: where SSTORE2 writes it", ({ packed, pointer, policy }) => {
    assert.strictEqual(configPointer(policy, packed), pointer)
  })
})
