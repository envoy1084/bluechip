import { assert, describe, it } from "@effect/vitest"
import { shardGroupsOf } from "../../../src/config/Role.ts"

describe("shardGroupsOf", () => {
  it.each(
    [
      { role: "all", expected: ["trading", "automations", "assistant", "notify", "singletons", "default"] },
      { role: "api", expected: [] },
      { role: "trading", expected: ["trading"] },
      { role: "automations", expected: ["automations"] },
      { role: "assistant", expected: ["assistant"] },
      { role: "notify", expected: ["notify"] },
      { role: "control", expected: ["singletons"] }
    ] as const
  )("$role", ({ expected, role }) => {
    assert.deepStrictEqual(shardGroupsOf(role), expected)
  })
})
