import { NotFound, Unavailable } from "@bluechip/domain/Errors"
import { assert, describe, it } from "@effect/vitest"
import { recoverCheckProblem } from "../../../../../src/features/recover/model/recoverText.ts"

describe("recoverCheckProblem", () => {
  it("Base didn't answer", () => {
    assert.strictEqual(
      recoverCheckProblem(new Unavailable({ dependency: "chain", retryAfterSeconds: null })),
      "We couldn't reach Base just now. Your recovery is unharmed, and we'll look again in a few seconds."
    )
  })

  it("any other failure", () => {
    assert.strictEqual(
      recoverCheckProblem(new NotFound({ resource: "recovery", id: "recovery_1" })),
      "We couldn't check on your recovery just now. It's unharmed, and we'll look again in a few seconds."
    )
  })
})
