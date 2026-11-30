import { deploymentOf } from "@bluechip/chain/ChainDeployment"
import { agentKey, agentSession, compileSession } from "@bluechip/chain/policies/Session"
import { draftSpec, TemplateId } from "@bluechip/domain/policies/Templates"
import { assert, describe, it } from "@effect/vitest"

const targets = [{ asset: "USDC", weight: 4000 }, { asset: "NVDA", weight: 6000 }] as const

describe("compileSession", () => {
  it.each(TemplateId.literals)("%s compiles on Base: the five policies and Circle's permit", (template) => {
    const spec = draftSpec({ template, preset: "balanced", stocks: ["NVDA"], targets })

    const policies = compileSession(deploymentOf("base"), spec, agentKey("agent_01"))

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

    const policies = compileSession(deploymentOf("sepolia"), spec, agentKey("agent_01"))

    assert.deepStrictEqual(policies.map((policy) => policy.type), [
      "anyCall",
      "custom",
      "execution",
      "rateLimit",
      "gas"
    ])
  })

  it("a renewal of the same agent and spec compiles the same policies", () => {
    const spec = draftSpec({ template: "rebalancer", preset: "active", stocks: ["NVDA"], targets })

    assert.deepStrictEqual(
      compileSession(deploymentOf("base"), spec, agentKey("agent_01")),
      compileSession(deploymentOf("base"), spec, agentKey("agent_01"))
    )
  })
})

describe("agentSession", () => {
  it("may pay its gas through a paymaster: Smart Sessions refuses one otherwise", () => {
    const spec = draftSpec({ template: "stockPicker", preset: "balanced", stocks: ["NVDA"], targets: [] })

    const session = agentSession({
      deployment: deploymentOf("base"),
      spec,
      agent: agentKey("agent_01"),
      signer: "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
      validUntil: 1_800_000_000
    })

    assert.strictEqual(session.sponsored, true)
  })
})
