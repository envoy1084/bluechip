import { assert, describe, it } from "@effect/vitest"
import * as Layer from "effect/Layer"
import { AssistantModels } from "../../../../src/modules/assistant/AssistantModels.ts"

// The layers never run here: only which model each tier names.
const model = (id: string) => ({ id, layer: Layer.empty as never })

describe("AssistantModels.modelOf", () => {
  const models = AssistantModels.make({
    conversation: model("claude-sonnet-5-5"),
    small: model("claude-haiku-5-5"),
    tiers: { small: model("claude-haiku-5-5"), best: model("claude-opus-5-5") }
  })

  it.each(
    [
      { tier: "small", expected: "claude-haiku-5-5" },
      { tier: "standard", expected: "claude-sonnet-5-5" },
      { tier: "best", expected: "claude-opus-5-5" }
    ] as const
  )("$tier: $expected", ({ expected, tier }) => {
    assert.strictEqual(models.modelOf(tier), expected)
  })

  it("a tier with no model of its own: the conversation model", () => {
    const one = AssistantModels.make({ conversation: model("claude-sonnet-5-5"), small: model("claude-haiku-5-5") })

    assert.strictEqual(one.modelOf("best"), "claude-sonnet-5-5")
  })
})
