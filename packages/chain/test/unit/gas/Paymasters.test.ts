import { circleUsdcOf } from "@bluechip/chain/gas/Paymasters"
import { assert, describe, it } from "@effect/vitest"
import { type Address, encodeAbiParameters, encodeEventTopics, erc20Abi, type Hex, type Log, zeroAddress } from "viem"
import { entryPoint07Abi } from "viem/account-abstraction"

const ACCOUNT: Address = "0x00000000000000000000000000000000b1C0FfEE"
const NEIGHBOUR: Address = "0x000000000000000000000000000000000000b0b0"
const PAYMASTER: Address = "0x6C973eBe80dCD8660841D4356bf15c32460271C9"
const POOL: Address = "0x000000000000000000000000000000000000bad1"
const USDC: Address = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
const ENTRY_POINT: Address = "0x0000000071727De22E5E9d8BAf0edAc6f37da032"
const FIRST: Hex = `0x${"11".repeat(32)}`
const SECOND: Hex = `0x${"22".repeat(32)}`
const parties = { usdc: USDC, paymaster: PAYMASTER, account: ACCOUNT }

// A bundle's logs in order, each given its position.
const bundle = (logs: ReadonlyArray<Omit<Log, "logIndex">>): ReadonlyArray<Log> =>
  logs.map((log, logIndex) => ({ ...log, logIndex }) as Log)

const base = { blockHash: null, blockNumber: null, transactionHash: null, transactionIndex: null, removed: false }

const transfer = (from: Address, to: Address, value: bigint) => ({
  ...base,
  address: USDC,
  topics: encodeEventTopics({ abi: erc20Abi, eventName: "Transfer", args: { from, to } }) as Log["topics"],
  data: encodeAbiParameters([{ type: "uint256" }], [value])
})

const beforeExecution = {
  ...base,
  address: ENTRY_POINT,
  topics: encodeEventTopics({ abi: entryPoint07Abi, eventName: "BeforeExecution" }) as Log["topics"],
  data: "0x" as Hex
}

const ran = (userOpHash: Hex, sender: Address, paymaster: Address) => ({
  ...base,
  address: ENTRY_POINT,
  topics: encodeEventTopics({
    abi: entryPoint07Abi,
    eventName: "UserOperationEvent",
    args: { userOpHash, sender, paymaster }
  }) as Log["topics"],
  data: encodeAbiParameters([{ type: "uint256" }, { type: "bool" }, { type: "uint256" }, { type: "uint256" }], [
    0n,
    true,
    0n,
    0n
  ])
})

describe("circleUsdcOf", () => {
  it("one operation: Circle's charge in validation, less the change sent back after it ran", () => {
    const logs = bundle([
      transfer(ACCOUNT, PAYMASTER, 500_000n),
      beforeExecution,
      transfer(ACCOUNT, POOL, 20_000_000n),
      transfer(PAYMASTER, ACCOUNT, 438_800n),
      ran(FIRST, ACCOUNT, PAYMASTER)
    ])

    assert.strictEqual(circleUsdcOf(logs, FIRST, parties), 61_200n)
  })

  it("the account's second operation in the bundle: the second charge, less its own change", () => {
    const logs = bundle([
      transfer(ACCOUNT, PAYMASTER, 500_000n),
      transfer(ACCOUNT, PAYMASTER, 400_000n),
      beforeExecution,
      transfer(PAYMASTER, ACCOUNT, 438_800n),
      ran(FIRST, ACCOUNT, PAYMASTER),
      transfer(PAYMASTER, ACCOUNT, 350_000n),
      ran(SECOND, ACCOUNT, PAYMASTER)
    ])

    assert.strictEqual(circleUsdcOf(logs, SECOND, parties), 50_000n)
  })

  it("another account's charge in the same bundle: not counted", () => {
    const logs = bundle([
      transfer(NEIGHBOUR, PAYMASTER, 900_000n),
      transfer(ACCOUNT, PAYMASTER, 500_000n),
      beforeExecution,
      transfer(PAYMASTER, NEIGHBOUR, 800_000n),
      ran(FIRST, NEIGHBOUR, PAYMASTER),
      transfer(PAYMASTER, ACCOUNT, 438_800n),
      ran(SECOND, ACCOUNT, PAYMASTER)
    ])

    assert.strictEqual(circleUsdcOf(logs, SECOND, parties), 61_200n)
  })

  it("an operation sponsored, with no paymaster: null", () => {
    const logs = bundle([beforeExecution, transfer(ACCOUNT, POOL, 20_000_000n), ran(FIRST, ACCOUNT, zeroAddress)])

    assert.strictEqual(circleUsdcOf(logs, FIRST, parties), null)
  })

  it("an operation not in the bundle: null", () => {
    const logs = bundle([transfer(ACCOUNT, PAYMASTER, 500_000n), beforeExecution, ran(FIRST, ACCOUNT, PAYMASTER)])

    assert.strictEqual(circleUsdcOf(logs, SECOND, parties), null)
  })
})
