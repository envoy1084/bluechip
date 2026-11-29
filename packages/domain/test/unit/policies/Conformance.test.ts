// What every policy in the catalog must satisfy, so a new one is checked by being registered.
import { POLICIES, PolicyEntry, PolicyId } from "@bluechip/domain/policies/AgentSpec"
import type { Field, PolicyType } from "@bluechip/domain/policies/Policy"
import { assert, describe, it } from "@effect/vitest"
import * as Schema from "effect/Schema"

const policies = POLICIES as unknown as ReadonlyArray<PolicyType<PolicyId, Schema.Codec<unknown, unknown>>>

describe("the policy catalog", () => {
  it("lists each policy once", () => {
    const ids = policies.map((policy) => policy.id)

    assert.strictEqual(new Set(ids).size, ids.length)
  })

  it.each(policies)("$id: its requirements and conflicts are policies of the catalog", (policy) => {
    const unknown = [...policy.requires, ...policy.conflicts].filter((id) =>
      !PolicyId.literals.includes(id as PolicyId)
    )

    assert.deepStrictEqual(unknown, [])
  })

  it.each(policies)("$id: its defaults survive JSON, as the API and the database store them", (policy) => {
    const codec = Schema.toCodecJson(PolicyEntry)
    const entry = { id: policy.id, config: policy.defaults } as PolicyEntry

    const decoded = Schema.decodeUnknownSync(codec)(JSON.parse(JSON.stringify(Schema.encodeSync(codec)(entry))))

    assert.deepStrictEqual(decoded, entry)
  })

  it.each(policies)("$id: every configuration field has editing hints, and only those", (policy) => {
    assert.deepStrictEqual(
      Object.keys(policy.fields as Record<string, Field>).sort(),
      Object.keys(policy.defaults as object).sort()
    )
  })

  it.each(policies)("$id: its defaults compared with themselves are the same", (policy) => {
    assert.strictEqual(policy.compare(policy.defaults, policy.defaults), "same")
  })
})
