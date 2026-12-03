import { deploymentOf } from "@bluechip/chain/ChainDeployment"
import { sessionContracts } from "@bluechip/chain/Deployment"
import { AGENT_INIT_ABI } from "@bluechip/chain/policies/AgentConfig"
import { agentKey, agentSession, compileSession, diffSessions } from "@bluechip/chain/policies/Session"
import { draftSpec, TemplateId } from "@bluechip/domain/policies/Templates"
import { assert, describe, it } from "@effect/vitest"
import { decodeAbiParameters } from "viem"
import { baseOnV2, guardsOf, v1, V2_GUARD } from "../../fixtures/Versions.ts"

const AGENT = { key: agentKey("agent_01"), lane: 0 }
const targets = [{ asset: "USDC", weight: 4000 }, { asset: "NVDA", weight: 6000 }] as const

describe("compileSession", () => {
  it.each(TemplateId.literals)("%s compiles on Base: the five policies and Circle's permit", (template) => {
    const spec = draftSpec({ template, preset: "balanced", stocks: ["NVDA"], targets })

    const policies = compileSession(deploymentOf("base"), spec, AGENT)

    assert.deepStrictEqual(policies.map((policy) => policy.type), [
      "anyCall",
      "custom",
      "execution",
      "rateLimit",
      "gas",
      "signTypedData"
    ])
  })

  it("paper has no Circle permit: its gas is sponsored", () => {
    const spec = draftSpec({ template: "stockPicker", preset: "balanced", stocks: ["NVDA"], targets: [] })

    const policies = compileSession(deploymentOf("sepolia"), spec, AGENT)

    assert.deepStrictEqual(policies.map((policy) => policy.type), [
      "anyCall",
      "custom",
      "execution",
      "rateLimit",
      "gas"
    ])
  })

  it("an agent's lane is in the configuration both slots take", () => {
    const spec = draftSpec({ template: "stockPicker", preset: "balanced", stocks: ["NVDA"], targets: [] })

    const policies = compileSession(deploymentOf("base"), spec, { ...AGENT, lane: 3 })

    const lanes = policies.flatMap((policy) =>
      policy.type === "custom" || policy.type === "execution"
        ? [decodeAbiParameters(AGENT_INIT_ABI, policy.initData)[0].lane]
        : []
    )
    assert.deepStrictEqual(lanes, [3, 3])
  })

  it("a renewal of the same agent and spec compiles the same policies", () => {
    const spec = draftSpec({ template: "rebalancer", preset: "active", stocks: ["NVDA"], targets })

    assert.deepStrictEqual(
      compileSession(deploymentOf("base"), spec, AGENT),
      compileSession(deploymentOf("base"), spec, AGENT)
    )
  })
})

describe("compileSession across versions", () => {
  const spec = draftSpec({ template: "stockPicker", preset: "balanced", stocks: ["NVDA"], targets: [] })

  it("a new session on a deployment whose current version is v2: v2's guard in both slots", () => {
    const policies = compileSession(baseOnV2, spec, AGENT)

    assert.deepStrictEqual(
      guardsOf(policies),
      [V2_GUARD, V2_GUARD]
    )
  })

  it("a session locked on v1, rebuilt after v2 is current: still v1's guard", () => {
    const policies = compileSession(baseOnV2, spec, AGENT, v1)

    assert.deepStrictEqual(
      guardsOf(policies),
      [v1.tradeGuard, v1.tradeGuard]
    )
  })
})

describe("diffSessions", () => {
  const spec = draftSpec({ template: "stockPicker", preset: "balanced", stocks: ["NVDA"], targets: [] })

  it("the same spec moved from v1 to v2: v1's guard out of both slots, v2's in", () => {
    const diff = diffSessions(baseOnV2, AGENT, { spec, contracts: v1 }, {
      spec,
      contracts: sessionContracts(baseOnV2)
    })

    assert.deepStrictEqual([guardsOf(diff.remove), guardsOf(diff.add)], [
      [v1.tradeGuard, v1.tradeGuard],
      [V2_GUARD, V2_GUARD]
    ])
  })

  it("a later change on the release it moved to: the carry compiles as installed, nothing to swap", () => {
    const moved = { ...sessionContracts(baseOnV2), movedFrom: v1 }

    const diff = diffSessions(baseOnV2, AGENT, { spec, contracts: moved }, { spec, contracts: moved })

    assert.deepStrictEqual([diff.remove, diff.add], [[], []])
  })

  it("the same spec moved from v1 to v2: v2's guard configured with v1's ledgers carried", () => {
    const diff = diffSessions(baseOnV2, AGENT, { spec, contracts: v1 }, {
      spec,
      contracts: { ...sessionContracts(baseOnV2), movedFrom: v1 }
    })

    const carried = diff.add.flatMap((policy) =>
      policy.type === "execution"
        ? [decodeAbiParameters(AGENT_INIT_ABI, policy.initData)[0].carry.fromGuard]
        : []
    )
    assert.deepStrictEqual(carried, [v1.tradeGuard])
  })

  it("the same spec on the same version: nothing to swap", () => {
    const diff = diffSessions(baseOnV2, AGENT, { spec, contracts: v1 }, { spec, contracts: v1 })

    assert.deepStrictEqual([diff.remove, diff.add], [[], []])
  })
})

describe("agentSession", () => {
  it("may pay its gas through a paymaster: Smart Sessions refuses one otherwise", () => {
    const spec = draftSpec({ template: "stockPicker", preset: "balanced", stocks: ["NVDA"], targets: [] })

    const session = agentSession({
      deployment: deploymentOf("base"),
      spec,
      agent: AGENT,
      signer: "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
      validUntil: 1_800_000_000
    })

    assert.strictEqual(session.sponsored, true)
  })
})
