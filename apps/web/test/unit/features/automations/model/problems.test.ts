import { AutomationProblem } from "@bluechip/domain/automations/Automation"
import { assert, describe, it } from "@effect/vitest"
import { hasProblemIn, problemAt, schemaProblems } from "../../../../../src/features/automations/model/problems.ts"

describe("schemaProblems", () => {
  it.each(
    [
      {
        name: "a setting",
        path: "settings.cooldownMinutes",
        expected: [{ part: "settings", index: null, field: "cooldownMinutes", message: "Pick another value." }]
      },
      {
        name: "a trigger's field",
        path: "trigger.config.bps",
        expected: [{ part: "trigger", index: null, field: "bps", message: "Pick another value." }]
      },
      {
        name: "an action as a whole",
        path: "action",
        expected: [{ part: "action", index: null, field: null, message: "Pick another value." }]
      },
      {
        name: "the name",
        path: "name",
        expected: [{ part: "name", index: null, field: null, message: "Pick another value." }]
      },
      {
        name: "the second condition's field",
        path: "conditions[1].config.minConfidenceBps",
        expected: [{ part: "conditions", index: 1, field: "minConfidenceBps", message: "Pick another value." }]
      },
      {
        name: "a condition as a whole",
        path: "conditions[0]",
        expected: [{ part: "conditions", index: 0, field: null, message: "Pick another value." }]
      },
      { name: "a path outside the parts", path: "agentId", expected: [] }
    ] as const
  )("$name", ({ path, expected }) => {
    assert.deepStrictEqual(
      schemaProblems({ [path]: [{ message: "Expected a value between 0 and 10080" }] }).map((problem) => ({
        ...problem
      })),
      [...expected]
    )
  })

  it("no errors", () => {
    assert.deepStrictEqual(schemaProblems(undefined), [])
  })
})

const problems = [
  new AutomationProblem({ part: "trigger", index: null, field: "bps", message: "Too large." }),
  new AutomationProblem({ part: "conditions", index: 1, field: null, message: "Only an agent with a mix." })
]

describe("problemAt", () => {
  it.each(
    [
      { name: "a field with a problem", part: "trigger", index: null, field: "bps", expected: "Too large." },
      { name: "another field of the part", part: "trigger", index: null, field: "symbol", expected: undefined },
      {
        name: "a condition by its place",
        part: "conditions",
        index: 1,
        field: null,
        expected: "Only an agent with a mix."
      },
      { name: "another condition", part: "conditions", index: 0, field: null, expected: undefined }
    ] as const
  )("$name", ({ part, index, field, expected }) => {
    assert.strictEqual(problemAt(problems, part, index, field), expected)
  })
})

describe("hasProblemIn", () => {
  it.each(
    [
      { name: "a part with a problem", part: "conditions", expected: true },
      { name: "a part without", part: "action", expected: false }
    ] as const
  )("$name", ({ part, expected }) => {
    assert.strictEqual(hasProblemIn(problems, part), expected)
  })
})
