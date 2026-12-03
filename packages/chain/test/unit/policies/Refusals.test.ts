import { deploymentOf } from "@bluechip/chain/ChainDeployment"
import { currentContracts, sessionContracts } from "@bluechip/chain/Deployment"
import { agentConfigsAbi, pricingAbi, standardRulesAbi, tradeGuardAbi } from "@bluechip/chain/policies/Deployed"
import { GUARD_CHECKS, refusalFrom, refusalOf } from "@bluechip/chain/policies/Refusals"
import { RULES } from "@bluechip/chain/policies/Rules"
import { assert, describe, it } from "@effect/vitest"
import * as GasPolicy from "@namera-ai/contracts/GasPolicy"
import { encodeErrorResult, parseAbi, zeroAddress } from "viem"
import { baseOnV2, v1, V2_GUARD } from "../../fixtures/Versions.ts"

const base = deploymentOf("base")
const PERMISSION = "0x00000000000000000000000000000000000000000000000000000000000000aa"
const NVDA = "0xb20000000000000000000078ee7ce2fE4908108C"
const sessionErrors = parseAbi([
  "error PolicyViolation(bytes32 permissionId, address policy)",
  "error ExecutionPolicyViolation(bytes32 permissionId, address policy, bytes reason)"
])

describe("refusalOf", () => {
  it("every error the guard, its modules and its rules revert with while trading has a sentence", () => {
    // Reverts of installing a configuration, which the owner's signature never reaches with bluechip's encoders and
    // checks, and of a call type bluechip never sends.
    const setup = [
      "InvalidMaxLegs",
      "InvalidMode",
      "InvalidPriceAges",
      "InvalidRule",
      "InvalidRuleSet",
      "InvalidScope",
      "InvalidTradable",
      "LossUnbounded",
      "NeedsNotMet",
      "NotARuleSet",
      "NotAscending",
      "NotInCatalog",
      "NotTheAgentsRuleSet",
      "SalesUnbounded",
      "TooManyEntries",
      "UnknownHook",
      "UnsupportedCallType",
      "UnsupportedVersion"
    ]
    const said = [...Object.keys(GUARD_CHECKS), ...RULES.flatMap((rule) => Object.keys(rule.errors))]

    const unsaid = [...tradeGuardAbi, ...pricingAbi, ...agentConfigsAbi, ...standardRulesAbi].flatMap((item) =>
      item.type === "error" && !setup.includes(item.name) && !said.includes(item.name) ? [item.name] : []
    )

    assert.deepStrictEqual(unsaid, [])
  })

  it.each(
    [
      {
        name: "a rule naming a stock",
        reason: encodeErrorResult({ abi: standardRulesAbi, errorName: "OverStockCap", args: [NVDA] }),
        expected: {
          policy: "stockCap",
          error: "OverStockCap",
          stock: "NVDA",
          message: "Would put too much of your money in NVDA."
        }
      },
      {
        name: "the rebalancer naming cash",
        reason: encodeErrorResult({ abi: standardRulesAbi, errorName: "WrongWay", args: [zeroAddress] }),
        expected: {
          policy: "rebalance",
          error: "WrongWay",
          stock: null,
          message: "Would move your cash away from its target."
        }
      },
      {
        name: "one of the guard's own checks",
        reason: encodeErrorResult({ abi: tradeGuardAbi, errorName: "PricesStale", args: [NVDA] }),
        expected: {
          policy: "trade",
          error: "PricesStale",
          stock: "NVDA",
          message: "Chainlink's price for NVDA is too old."
        }
      },
      {
        name: "a route that didn't add up",
        reason: encodeErrorResult({ abi: tradeGuardAbi, errorName: "CashWithoutAsset" }),
        expected: {
          policy: "trade",
          error: "CashWithoutAsset",
          stock: null,
          message: "The route didn't add up, so the trade was stopped. Nothing moved."
        }
      },
      {
        name: "more cash than one operation may spend",
        reason: encodeErrorResult({ abi: tradeGuardAbi, errorName: "OverMaxCash" }),
        expected: {
          policy: "tradeSize",
          error: "OverMaxCash",
          stock: null,
          message: "More at once than it trades on its own."
        }
      },
      {
        name: "a share limit naming a stock",
        reason: encodeErrorResult({ abi: standardRulesAbi, errorName: "OverDailyUnits", args: [NVDA] }),
        expected: {
          policy: "unitLimits",
          error: "OverDailyUnits",
          stock: "NVDA",
          message: "More NVDA shares today than its share limit."
        }
      }
    ] as const
  )("the guard in execution: $name", ({ expected, reason }) => {
    const data = encodeErrorResult({
      abi: sessionErrors,
      errorName: "ExecutionPolicyViolation",
      args: [PERMISSION, currentContracts(base).tradeGuard, reason]
    })

    assert.deepStrictEqual(refusalOf(base, sessionContracts(base), data), expected)
  })

  it.each(
    [
      {
        name: "TradeGuard",
        policy: currentContracts(base).tradeGuard,
        expected: {
          policy: "trade",
          error: null,
          stock: null,
          message:
            "Not a trade it may make: another stock or venue, the other direction, or over its most at once or a day."
        }
      },
      {
        name: "Namera's gas limit",
        policy: GasPolicy.addressV1,
        expected: { policy: "gasBudget", error: null, stock: null, message: "It has used today's gas." }
      },
      { name: "another policy", policy: "0x000000000000000000000000000000000000dEaD", expected: undefined }
    ] as const
  )("a policy in validation: $name", ({ expected, policy }) => {
    const data = encodeErrorResult({ abi: sessionErrors, errorName: "PolicyViolation", args: [PERMISSION, policy] })

    assert.deepStrictEqual(refusalOf(base, sessionContracts(base), data), expected)
  })

  it("another contract's revert", () => {
    assert.strictEqual(refusalOf(base, sessionContracts(base), "0x08c379a0"), undefined)
  })

  it("a session's v1 guard refusing after v2 is current: read through the session's contracts", () => {
    const data = encodeErrorResult({
      abi: sessionErrors,
      errorName: "PolicyViolation",
      args: [PERMISSION, v1.tradeGuard]
    })

    assert.deepStrictEqual(refusalOf(baseOnV2, v1, data)?.policy, "trade")
  })

  it("a v1 guard's refusal read through v2's contracts: another contract's", () => {
    const data = encodeErrorResult({
      abi: sessionErrors,
      errorName: "PolicyViolation",
      args: [PERMISSION, v1.tradeGuard]
    })

    assert.strictEqual(refusalOf(baseOnV2, sessionContracts(baseOnV2), data), undefined)
  })

  it("v2's guard refusing a session locked on v2", () => {
    const data = encodeErrorResult({ abi: sessionErrors, errorName: "PolicyViolation", args: [PERMISSION, V2_GUARD] })

    assert.deepStrictEqual(refusalOf(baseOnV2, sessionContracts(baseOnV2), data)?.policy, "trade")
  })
})

describe("refusalFrom", () => {
  it("finds the refusal in an error's cause", () => {
    const data = encodeErrorResult({
      abi: sessionErrors,
      errorName: "PolicyViolation",
      args: [PERMISSION, GasPolicy.addressV1]
    })
    const failure = new Error("UserOperation reverted", { cause: new Error(`AA23 reverted ${data}`) })

    assert.deepStrictEqual(refusalFrom(base, sessionContracts(base), failure), {
      policy: "gasBudget",
      error: null,
      stock: null,
      message: "It has used today's gas."
    })
  })

  it("finds the refusal in a bundler's revert data when its words only say execution reverted", () => {
    const data = encodeErrorResult({
      abi: sessionErrors,
      errorName: "PolicyViolation",
      args: [PERMISSION, GasPolicy.addressV1]
    })
    const failure = new Error("simulation failed", {
      cause: {
        message: "The bundler rejected the user operation with code -32521: execution reverted",
        reason: { _tag: "Rejected", code: -32521, data, message: "execution reverted" }
      }
    })

    assert.deepStrictEqual(refusalFrom(base, sessionContracts(base), failure), {
      policy: "gasBudget",
      error: null,
      stock: null,
      message: "It has used today's gas."
    })
  })

  it("an error with no refusal in it", () => {
    assert.strictEqual(refusalFrom(base, sessionContracts(base), new Error("AA21 didn't pay prefund")), undefined)
  })
})
