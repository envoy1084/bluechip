import { systemPrompt } from "@bluechip/domain/assistant/SystemPrompt"
import { assert, describe, it } from "@effect/vitest"

describe("systemPrompt", () => {
  const base = { money: "paper", today: "2026-11-30", agents: [], memories: [], focus: null } as const

  it("in Telegram, only the answer after the tools is written", () => {
    const { instructions } = systemPrompt({ ...base, surface: "telegram" })

    assert.isTrue(instructions.includes("Write nothing before or between tool calls"))
  })

  it("in the web app, the chat's rule doesn't apply", () => {
    const { instructions } = systemPrompt({ ...base, surface: "web" })

    assert.isFalse(instructions.includes("Write nothing before or between tool calls"))
  })
})
