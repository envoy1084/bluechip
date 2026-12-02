import { fillLogsOf, fillOf } from "@bluechip/chain/market/Fills"
import { assert, describe, it } from "@effect/vitest"
import { type Address, encodeAbiParameters, encodeEventTopics, erc20Abi, type Log } from "viem"

const ACCOUNT: Address = "0x00000000000000000000000000000000b1C0FfEE"
const POOL: Address = "0x000000000000000000000000000000000000bad1"
const AAPL_POOL: Address = "0x000000000000000000000000000000000000bad2"
const NVDA_POOL: Address = "0x000000000000000000000000000000000000bad3"
const AMZN_POOL: Address = "0x000000000000000000000000000000000000bad4"
const FIRST_HOP: Address = "0x000000000000000000000000000000000000bad5"
const LAST_HOP: Address = "0x000000000000000000000000000000000000bad6"
const PAYMASTER: Address = "0x000000000000000000000000000000000000fee1"
const USDC: Address = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
const AAPL: Address = "0x00000000000000000000000000000000000aaa01"
const NVDA: Address = "0x00000000000000000000000000000000000aaa02"
const AMZN: Address = "0x00000000000000000000000000000000000aaa03"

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

const buy = (stock: Address) => ({ tokenIn: USDC, tokenOut: stock })
const sell = (stock: Address) => ({ tokenIn: stock, tokenOut: USDC })

describe("fillLogsOf", () => {
  it("three buys in their own pools, each paying out first: each fills with its own USDC", () => {
    const logs = [
      transfer(AAPL, AAPL_POOL, ACCOUNT, 5n),
      transfer(USDC, ACCOUNT, AAPL_POOL, 175n),
      transfer(NVDA, NVDA_POOL, ACCOUNT, 6n),
      transfer(USDC, ACCOUNT, NVDA_POOL, 78n),
      transfer(AMZN, AMZN_POOL, ACCOUNT, 7n),
      transfer(USDC, ACCOUNT, AMZN_POOL, 131n)
    ]
    const trades = [buy(AAPL), buy(NVDA), buy(AMZN)]

    const split = fillLogsOf(logs, trades, ACCOUNT)

    assert.deepStrictEqual(split.map((own, index) => fillOf(own, trades[index]!, ACCOUNT)), [
      { amountIn: 175n, amountOut: 5n },
      { amountIn: 78n, amountOut: 6n },
      { amountIn: 131n, amountOut: 7n }
    ])
  })

  it("a buy in its pool, then a buy along a path paid ahead: each fills with its own USDC", () => {
    const logs = [
      transfer(AAPL, AAPL_POOL, ACCOUNT, 5n),
      transfer(USDC, ACCOUNT, AAPL_POOL, 175n),
      transfer(USDC, ACCOUNT, FIRST_HOP, 78n),
      transfer(NVDA, LAST_HOP, ACCOUNT, 6n)
    ]
    const trades = [buy(AAPL), buy(NVDA)]

    const split = fillLogsOf(logs, trades, ACCOUNT)

    assert.deepStrictEqual(split.map((own, index) => fillOf(own, trades[index]!, ACCOUNT)), [
      { amountIn: 175n, amountOut: 5n },
      { amountIn: 78n, amountOut: 6n }
    ])
  })

  it("two sales, the first along a path paid after: each fills with its own USDC", () => {
    const logs = [
      transfer(NVDA, ACCOUNT, FIRST_HOP, 10n),
      transfer(USDC, LAST_HOP, ACCOUNT, 150n),
      transfer(USDC, AMZN_POOL, ACCOUNT, 90n),
      transfer(AMZN, ACCOUNT, AMZN_POOL, 4n)
    ]
    const trades = [sell(NVDA), sell(AMZN)]

    const split = fillLogsOf(logs, trades, ACCOUNT)

    assert.deepStrictEqual(split.map((own, index) => fillOf(own, trades[index]!, ACCOUNT)), [
      { amountIn: 10n, amountOut: 150n },
      { amountIn: 4n, amountOut: 90n }
    ])
  })

  it("a sale, then a buy with what it brought: the USDC in is the sale's, the USDC out the buy's", () => {
    const logs = [
      transfer(USDC, NVDA_POOL, ACCOUNT, 150n),
      transfer(NVDA, ACCOUNT, NVDA_POOL, 10n),
      transfer(AAPL, AAPL_POOL, ACCOUNT, 3n),
      transfer(USDC, ACCOUNT, AAPL_POOL, 149n)
    ]
    const trades = [sell(NVDA), buy(AAPL)]

    const split = fillLogsOf(logs, trades, ACCOUNT)

    assert.deepStrictEqual(split.map((own, index) => fillOf(own, trades[index]!, ACCOUNT)), [
      { amountIn: 10n, amountOut: 150n },
      { amountIn: 149n, amountOut: 3n }
    ])
  })

  it("a buy split across two pools: both halves are the buy's", () => {
    const logs = [
      transfer(AAPL, AAPL_POOL, ACCOUNT, 2n),
      transfer(USDC, ACCOUNT, AAPL_POOL, 60n),
      transfer(AAPL, POOL, ACCOUNT, 1n),
      transfer(USDC, ACCOUNT, POOL, 40n),
      transfer(NVDA, NVDA_POOL, ACCOUNT, 4n),
      transfer(USDC, ACCOUNT, NVDA_POOL, 50n)
    ]
    const trades = [buy(AAPL), buy(NVDA)]

    const split = fillLogsOf(logs, trades, ACCOUNT)

    assert.deepStrictEqual(split.map((own, index) => fillOf(own, trades[index]!, ACCOUNT)), [
      { amountIn: 100n, amountOut: 3n },
      { amountIn: 50n, amountOut: 4n }
    ])
  })

  it("USDC leaving after the last buy (a paymaster's charge): no trade's", () => {
    const logs = [
      transfer(AAPL, AAPL_POOL, ACCOUNT, 2n),
      transfer(USDC, ACCOUNT, AAPL_POOL, 70n),
      transfer(NVDA, NVDA_POOL, ACCOUNT, 1n),
      transfer(USDC, ACCOUNT, NVDA_POOL, 30n),
      transfer(USDC, ACCOUNT, PAYMASTER, 9n)
    ]
    const trades = [buy(AAPL), buy(NVDA)]

    const split = fillLogsOf(logs, trades, ACCOUNT)

    assert.deepStrictEqual(split.map((own, index) => fillOf(own, trades[index]!, ACCOUNT)), [
      { amountIn: 70n, amountOut: 2n },
      { amountIn: 30n, amountOut: 1n }
    ])
  })

  it("one trade: every transfer of its tokens is its own, as fillOf reads the whole receipt", () => {
    const logs = [
      transfer(AAPL, AAPL_POOL, ACCOUNT, 2n),
      transfer(USDC, ACCOUNT, AAPL_POOL, 70n),
      transfer(USDC, ACCOUNT, PAYMASTER, 9n)
    ]

    const split = fillLogsOf(logs, [buy(AAPL)], ACCOUNT)

    assert.deepStrictEqual(split, [logs])
  })

  it("transfers that don't touch the account: no trade's", () => {
    const logs = [transfer(USDC, POOL, PAYMASTER, 70n), transfer(AAPL, PAYMASTER, POOL, 2n)]

    const split = fillLogsOf(logs, [buy(AAPL), buy(NVDA)], ACCOUNT)

    assert.deepStrictEqual(split, [[], []])
  })
})
