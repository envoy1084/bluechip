import { assert, describe, it } from "@effect/vitest"

import { contractName } from "../../../contracts/artifacts.ts"
import {
  broadcastCreations,
  completeRecords,
  type DeploymentFile,
  type DeploymentRecord,
  sepoliaModule
} from "../../../contracts/records.ts"

const guard: DeploymentRecord = {
  artifact: "TradeGuard.sol:TradeGuard",
  args: "0x01",
  address: "0x8d78fa2e59ef67208033d6ff1c7c61efdf62819d",
  salt: "0x02",
  initcodeHash: "0x03",
  runtimeCodeHash: "0x04"
}

const observed: DeploymentFile = { chainId: 8453, contracts: { "bluechip.trade-guard.v1": guard } }

const source = {
  commit: "abc",
  compiler: "0.8.38+commit.1835d247",
  evmVersion: "cancun",
  optimizerRuns: 1_000_000,
  viaIR: true
}

const creation = {
  transactionHash: "0xaa",
  blockNumber: 7,
  blockHash: "0xbb",
  deployer: "0x00000000000000000000000000000000b1C0FfEE"
} as const

describe("contractName", () => {
  it("is the part of a Foundry artifact after its file", () => {
    assert.strictEqual(contractName("TradeGuard.sol:TradeGuard"), "TradeGuard")
  })
})

describe("broadcastCreations", () => {
  it("finds the CREATE2 transaction that made a recorded contract", () => {
    const run = {
      transactions: [
        { hash: "0x01", transactionType: "CALL", contractAddress: null },
        { hash: "0xaa", transactionType: "CREATE2", contractAddress: "0x8D78FA2e59eF67208033d6Ff1c7C61EFdf62819d" }
      ]
    } as const

    assert.deepStrictEqual([...broadcastCreations(observed, run)], [["bluechip.trade-guard.v1", "0xaa"]])
  })

  it("finds nothing for a contract the run didn't create", () => {
    const run = {
      transactions: [{
        hash: "0xaa",
        transactionType: "CREATE2",
        contractAddress: "0x00000000000000000000000000000000000000Aa"
      }]
    } as const

    assert.deepStrictEqual([...broadcastCreations(observed, run)], [])
  })

  it("finds nothing for a creation that was never sent", () => {
    const run = {
      transactions: [{ hash: null, transactionType: "CREATE2", contractAddress: guard.address }]
    } as const

    assert.deepStrictEqual([...broadcastCreations(observed, run)], [])
  })
})

describe("completeRecords", () => {
  it("adds the creating transaction and the source to a new record", () => {
    const created = new Map([["bluechip.trade-guard.v1", creation]])

    const result = completeRecords(observed, undefined, created, () => source)

    assert.deepStrictEqual(result, {
      file: {
        chainId: 8453,
        contracts: {
          "bluechip.trade-guard.v1": {
            ...guard,
            address: "0x8D78FA2e59eF67208033d6Ff1c7C61EFdf62819d",
            transaction: creation,
            source
          }
        }
      },
      problems: []
    })
  })

  it("records a contract already on chain without a transaction", () => {
    const result = completeRecords(observed, undefined, new Map(), () => source)

    assert.deepStrictEqual(result.file.contracts["bluechip.trade-guard.v1"], {
      ...guard,
      address: "0x8D78FA2e59eF67208033d6Ff1c7C61EFdf62819d",
      source
    })
  })

  it("keeps an earlier record of the same code as it was", () => {
    const earlier: DeploymentFile = {
      chainId: 8453,
      contracts: {
        "bluechip.trade-guard.v1": { ...guard, transaction: creation, source: { ...source, commit: "old" } }
      }
    }

    const result = completeRecords(observed, earlier, new Map(), () => source)

    assert.deepStrictEqual(result, { file: earlier, problems: [] })
  })

  it("reports code on chain that differs from its record at the same address", () => {
    const earlier: DeploymentFile = {
      chainId: 8453,
      contracts: { "bluechip.trade-guard.v1": { ...guard, runtimeCodeHash: "0x05" } }
    }

    const result = completeRecords(observed, earlier, new Map(), () => source)

    assert.deepStrictEqual(result.problems, [
      "bluechip.trade-guard.v1: the code on chain differs from the recorded code"
    ])
  })
})

describe("sepoliaModule", () => {
  const address = (n: number) => `0x${n.toString(16).padStart(40, "0")}` as const
  const paper: DeploymentFile = {
    chainId: 84_532,
    contracts: {
      "bluechip.trade-guard.v1": { ...guard, address: address(1) },
      "bluechip.catalogs.v1": { ...guard, artifact: "Catalogs.sol:Catalogs", address: address(25) }
    },
    paper: {
      operator: address(2),
      catalog: address(26),
      usdc: address(3),
      weth: address(4),
      cbBtc: address(5),
      feedWriter: address(6),
      sequencerFeed: address(7),
      ethFeed: address(8),
      cbBtcFeed: address(9),
      factory: address(10),
      router: address(11),
      quoter: address(12),
      aggregator: address(13),
      allowanceHolder: address(14),
      settler: address(15),
      usdcWethPool: address(22),
      usdcCbBtcPool: address(23),
      stocks: {
        TSLA: {
          token: address(16),
          feed: address(17),
          pool: address(18),
          wethPool: address(24),
          cbBtcPool: address(0)
        },
        AAPL: { token: address(19), feed: address(20), pool: address(21), wethPool: address(0), cbBtcPool: address(0) }
      }
    }
  }

  it("fails for a record without paper's exchange", () => {
    assert.throws(() => sepoliaModule(observed, false), /no paper exchange/)
  })

  it("lists paper's stocks by symbol and bluechip's contracts by name, leaving out those not deployed", () => {
    const module = sepoliaModule(paper, false)

    assert.match(module, /tradeGuard: "0x0000000000000000000000000000000000000001"/)
    assert.match(module, /catalogs: "0x0000000000000000000000000000000000000019"/)
    assert.notMatch(module, /standardRules:/)
    assert.isBelow(module.indexOf("\"AAPL\""), module.indexOf("\"TSLA\""))
  })

  it("names paper's published catalog, null before it is", () => {
    assert.match(sepoliaModule(paper, false), /catalog: "0x000000000000000000000000000000000000001[aA]"/)
    const unpublished = { ...paper, paper: { ...paper.paper!, catalog: address(0) } }
    assert.match(sepoliaModule(unpublished, false), /catalog: null/)
  })

  it("lists a stock's hop pools, null where paper has none", () => {
    const module = sepoliaModule(paper, false)

    assert.match(module, /usdcWethPool: "0x0000000000000000000000000000000000000016"/)
    assert.match(module, /wethPool: "0x0000000000000000000000000000000000000018",\s*cbBtcPool: null/)
  })

  it("marks addresses predicted before paper is deployed", () => {
    assert.match(sepoliaModule(paper, true), /predicted: true/)
  })
})
