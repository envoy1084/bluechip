import { circleUsdcOf } from "@bluechip/chain/gas/Paymasters"
import { assert, describe, it } from "@effect/vitest"
import { type Address, encodeAbiParameters, encodeEventTopics, erc20Abi, type Log } from "viem"

const ACCOUNT: Address = "0x00000000000000000000000000000000b1C0FfEE"
const PAYMASTER: Address = "0x6C973eBe80dCD8660841D4356bf15c32460271C9"
const POOL: Address = "0x000000000000000000000000000000000000bad1"
const USDC: Address = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
const OTHER_TOKEN: Address = "0x00000000000000000000000000000000000aaa01"
const parties = { usdc: USDC, paymaster: PAYMASTER, account: ACCOUNT }

const transfer = (token: Address, from: Address, to: Address, value: bigint): Log => ({
  address: token,
  topics: encodeEventTopics({ abi: erc20Abi, eventName: "Transfer", args: { from, to } }) as Log["topics"],
  data: encodeAbiParameters([{ type: "uint256" }], [value]),
  blockHash: null,
  blockNumber: null,
  logIndex: null,
  transactionHash: null,
  transactionIndex: null,
  removed: false
})

describe("circleUsdcOf", () => {
  it("the USDC the account sent Circle's paymaster", () => {
    const logs = [transfer(USDC, ACCOUNT, POOL, 20_000_000n), transfer(USDC, ACCOUNT, PAYMASTER, 61_200n)]

    assert.strictEqual(circleUsdcOf(logs, parties), 61_200n)
  })

  it("an amount taken up front, part sent back: the difference", () => {
    const logs = [transfer(USDC, ACCOUNT, PAYMASTER, 500_000n), transfer(USDC, PAYMASTER, ACCOUNT, 438_800n)]

    assert.strictEqual(circleUsdcOf(logs, parties), 61_200n)
  })

  it("nothing sent to the paymaster: null, it wasn't paid through it", () => {
    const logs = [transfer(USDC, ACCOUNT, POOL, 20_000_000n), transfer(OTHER_TOKEN, ACCOUNT, PAYMASTER, 5n)]

    assert.strictEqual(circleUsdcOf(logs, parties), null)
  })
})
