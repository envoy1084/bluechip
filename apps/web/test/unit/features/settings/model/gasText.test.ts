import { Forbidden, Unavailable } from "@bluechip/domain/Errors"
import { assert, describe, it } from "@effect/vitest"
import { gasChangeProblem } from "../../../../../src/features/settings/model/gasText.ts"

describe("gasChangeProblem", () => {
  it("a mode the plan doesn't offer", () => {
    assert.strictEqual(
      gasChangeProblem(new Forbidden()),
      "Your plan doesn't include that gas setting. Nothing changed."
    )
  })

  it("anything else", () => {
    assert.strictEqual(
      gasChangeProblem(new Unavailable({ dependency: "database", retryAfterSeconds: null })),
      "We couldn't change your gas setting. Nothing changed, so try again."
    )
  })
})
