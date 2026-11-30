import { AgentName } from "@bluechip/domain/agents/Agent"
import { assert, describe, it } from "@effect/vitest"
import * as Schema from "effect/Schema"

describe("AgentName", () => {
  it.each(
    [
      { name: "a name", input: "Tech picker", expected: { value: "Tech picker" } },
      { name: "forty characters", input: "x".repeat(40), expected: { value: "x".repeat(40) } },
      { name: "empty", input: "", expected: { issues: [{ path: [], message: "Give it a name." }] } },
      {
        name: "forty-one characters",
        input: "x".repeat(41),
        expected: { issues: [{ path: [], message: "Keep it to 40 characters." }] }
      }
    ] as const
  )("$name", ({ expected, input }) => {
    assert.deepStrictEqual(Schema.toStandardSchemaV1(AgentName)["~standard"].validate(input), expected)
  })
})
