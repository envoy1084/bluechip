import { assert, describe, it } from "@effect/vitest"
import { profileSaveProblem } from "../../../../../src/features/settings/model/profileWords.ts"

describe("profileSaveProblem", () => {
  it.each([
    { name: "a bio too long", reason: "tooLong" as const, expected: "Keep it to 160 characters." },
    {
      name: "a bio that sounds like staff",
      reason: "staffWords" as const,
      expected: "Leave out words that sound like bluechip's staff, such as official or support."
    },
    { name: "a bio with a link", reason: "links" as const, expected: "Leave out links and web addresses." },
    { name: "no name", reason: "noName" as const, expected: "Claim a name first: your profile lives at it." },
    { name: "anything else", reason: null, expected: "We couldn't save that. Try again." }
  ])("$name", ({ expected, reason }) => {
    assert.strictEqual(profileSaveProblem(reason), expected)
  })
})
