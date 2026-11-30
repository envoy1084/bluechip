import { jitterSeconds } from "@bluechip/domain/automations/Jitter"
import { assert, describe, it } from "@effect/vitest"

describe("jitterSeconds", () => {
  it("no window: no wait", () => {
    assert.strictEqual(jitterSeconds("automation_1", "schedule:a", 0), 0)
  })

  it("a run: within its window, the same each time", () => {
    const first = jitterSeconds("automation_1", "schedule:2026-11-30T14:30:00.000Z", 120)

    assert.isTrue(first >= 0 && first <= 120)
    assert.strictEqual(jitterSeconds("automation_1", "schedule:2026-11-30T14:30:00.000Z", 120), first)
  })

  it("a thousand automations due at once: spread over the window, none past it", () => {
    const waits = Array.from({ length: 1_000 }, (_, n) => jitterSeconds(`automation_${n}`, "schedule:open", 120))
    const minutes = [waits.filter((wait) => wait < 60).length, waits.filter((wait) => wait >= 60).length]

    assert.isTrue(Math.max(...waits) <= 120)
    assert.isTrue(minutes[0]! > 400 && minutes[1]! > 400)
  })
})
