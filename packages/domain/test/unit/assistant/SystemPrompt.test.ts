import { systemPrompt } from "@bluechip/domain/assistant/SystemPrompt"
import { assert, describe, it } from "@effect/vitest"

describe("systemPrompt", () => {
  const base = { money: "paper", today: "2026-11-30", agents: [], memories: [], focus: null } as const

  it("in Telegram, only the answer after the tools is written", () => {
    const { surface } = systemPrompt({ ...base, surface: "telegram" })

    assert.isTrue(surface.includes("Write nothing before or between tool calls"))
  })

  it("in the web app, the chat's rule doesn't apply", () => {
    const { surface } = systemPrompt({ ...base, surface: "web" })

    assert.isFalse(surface.includes("Write nothing before or between tool calls"))
  })

  it("the instructions are the same on the web and in Telegram, so both share their cache", () => {
    const web = systemPrompt({ ...base, surface: "web" })
    const telegram = systemPrompt({ ...base, surface: "telegram" })

    assert.strictEqual(web.instructions, telegram.instructions)
  })

  it("the instructions keep it to bluechip and stocks, and say how to decline the rest", () => {
    const { instructions } = systemPrompt({ ...base, surface: "web" })

    assert.isTrue(instructions.includes("## What you talk about"))
    assert.isTrue(instructions.includes("Out of scope: everything else, such as writing or explaining code"))
  })
})
