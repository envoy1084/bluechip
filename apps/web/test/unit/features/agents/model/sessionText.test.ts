import { PolicyChange, SpecChanges } from "@bluechip/domain/policies/Catalog"
import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import { sessionChangeLine, sessionWhen } from "../../../../../src/features/agents/model/sessionText.ts"

const locked = {
  status: "active",
  createdBy: "owner",
  createdAt: DateTime.makeUnsafe("2026-08-24T14:28:00Z"),
  installedAt: DateTime.makeUnsafe("2026-08-24T14:30:00Z"),
  validUntil: DateTime.makeUnsafe("2026-11-22T14:30:00Z"),
  endedAt: null
} as const

describe("sessionWhen", () => {
  it("says when it was locked, in the viewer's time, and until when", () => {
    assert.strictEqual(sessionWhen(locked, "Asia/Kolkata"), "Locked Mon 24 Aug, 20:00 by you, until 22 Nov")
  })

  it("says when one never locked was asked", () => {
    assert.strictEqual(
      sessionWhen({ ...locked, status: "failed", installedAt: null }, "UTC"),
      "Asked 24 Aug by you"
    )
  })

  it("says when it ended", () => {
    assert.strictEqual(
      sessionWhen({ ...locked, status: "replaced", endedAt: DateTime.makeUnsafe("2026-09-02T09:00:00Z") }, "UTC"),
      "Locked Mon 24 Aug, 14:30 by you, ended 2 Sep"
    )
  })

  it.each(
    [
      { author: "assistant", expected: "Locked Mon 24 Aug, 14:30 asked by the assistant, signed by you, until 22 Nov" },
      { author: "automation", expected: "Locked Mon 24 Aug, 14:30 asked by an automation, signed by you, until 22 Nov" }
    ] as const
  )("names who asked: $author", ({ author, expected }) => {
    assert.strictEqual(sessionWhen({ ...locked, createdBy: author }, "UTC"), expected)
  })
})

describe("sessionChangeLine", () => {
  it("says a first session's are its first rules", () => {
    assert.strictEqual(sessionChangeLine(null), "Its first rules.")
  })

  it("says a renewal", () => {
    assert.strictEqual(
      sessionChangeLine(new SpecChanges({ overall: "same", policies: [] })),
      "The same rules, renewed."
    )
  })

  it("names each rule that moved", () => {
    const changes = new SpecChanges({
      overall: "looser",
      policies: [
        new PolicyChange({ policy: "trade", change: "looser" }),
        new PolicyChange({ policy: "fairPrice", change: "added" })
      ]
    })

    assert.strictEqual(sessionChangeLine(changes), "Stocks and direction looser, Fair price added.")
  })
})
