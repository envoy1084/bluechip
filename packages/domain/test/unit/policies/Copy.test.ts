import { AgentSpec } from "@bluechip/domain/policies/AgentSpec"
import { type CopyChange, copyFit } from "@bluechip/domain/policies/Copy"
import { assert, describe, it } from "@effect/vitest"

describe("copyFit", () => {
  it.each(
    [
      {
        name: "every venue offered: unchanged",
        venues: ["pools", "kyber"],
        offered: ["pools", "kyber"],
        newerRules: false,
        expected: { venues: ["pools", "kyber"], changes: [] }
      },
      {
        name: "0x not offered: left out",
        venues: ["pools", "kyber", "zeroEx"],
        offered: ["pools", "kyber"],
        newerRules: false,
        expected: { venues: ["pools", "kyber"], changes: ["venues:venueNotOffered"] }
      },
      {
        name: "only aggregators, none offered (paper): pools",
        venues: ["kyber"],
        offered: ["pools"],
        newerRules: false,
        expected: { venues: ["pools"], changes: ["venues:venueNotOffered"] }
      },
      {
        name: "a newer rules engine: said",
        venues: ["pools"],
        offered: ["pools"],
        newerRules: true,
        expected: { venues: ["pools"], changes: ["rulesEngine:newerRulesEngine"] }
      }
    ] as const
  )("$name", ({ expected, newerRules, offered, venues }) => {
    const spec = new AgentSpec({ policies: [{ id: "venues", config: { venues: [...venues] } }] })

    const fitted = copyFit(spec, { offered, newerRules })
    const kept = fitted.spec.policies.find((entry) => entry.id === "venues")?.config as { venues: Array<string> }

    assert.deepStrictEqual<unknown>(
      { venues: kept.venues, changes: fitted.changes.map((change: CopyChange) => `${change.policy}:${change.why}`) },
      expected
    )
  })
})
