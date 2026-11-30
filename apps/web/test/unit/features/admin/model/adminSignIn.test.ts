import { SignatureRejected } from "@bluechip/domain/Errors"
import { assert, describe, it } from "@effect/vitest"
import { adminPasskeyProblem } from "../../../../../src/features/admin/model/adminSignIn.ts"

describe("adminPasskeyProblem", () => {
  it("signing in with a passkey that isn't an admin's", () => {
    assert.deepStrictEqual(adminPasskeyProblem(new SignatureRejected({ reason: "unknownPasskey" }), "signIn"), {
      quiet: false,
      text: "That passkey isn't an admin's. Use the one you set up from your invite."
    })
  })

  it("an invite used or expired", () => {
    assert.deepStrictEqual(adminPasskeyProblem(new SignatureRejected({ reason: "invalid" }), "enroll"), {
      quiet: false,
      text: "This invite has been used or has expired. Ask for a new one: each works once, for 24 hours."
    })
  })

  it("a cancelled prompt: a quiet note", () => {
    assert.deepStrictEqual(adminPasskeyProblem({ name: "NotAllowedError" }, "signIn"), {
      quiet: true,
      text: "You cancelled Face ID. You're not signed in."
    })
  })

  it("anything else while enrolling", () => {
    assert.deepStrictEqual(adminPasskeyProblem(new Error("offline"), "enroll"), {
      quiet: false,
      text: "Face ID didn't finish, or the request couldn't be sent. No passkey was saved."
    })
  })
})
