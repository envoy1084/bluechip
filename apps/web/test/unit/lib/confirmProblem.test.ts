import { Conflict, NotFound, SignatureRejected, Unavailable } from "@bluechip/domain/Errors"
import { assert, describe, it } from "@effect/vitest"
import { type ConfirmProblem, confirmProblem } from "../../../src/lib/confirmProblem.ts"
import { PasskeyFailed } from "../../../src/lib/passkey.ts"

describe("confirmProblem", () => {
  it.each<{ name: string; error: unknown; expected: ConfirmProblem }>(
    [
      {
        name: "Face ID closed",
        error: new PasskeyFailed({ cause: new DOMException("closed", "NotAllowedError") }),
        expected: { outcome: "cancelled", text: "You cancelled Face ID. Nothing was sent." }
      },
      {
        name: "a passkey this browser can't use",
        error: new PasskeyFailed({ cause: new DOMException("no", "NotSupportedError") }),
        expected: {
          outcome: "failed",
          text: "This browser can't use passkeys. Try Safari or Chrome on your phone. Nothing was sent."
        }
      },
      {
        name: "a prompt that failed for a reason the browser doesn't name",
        error: new PasskeyFailed({ cause: new Error("gone") }),
        expected: {
          outcome: "failed",
          text: "Face ID didn't finish, or the request couldn't be sent. Nothing was sent."
        }
      },
      {
        name: "the signing request ran out",
        error: new NotFound({ resource: "signingRequest", id: "sig_1" }),
        expected: {
          outcome: "failed",
          text: "The trade ran out before it was signed, so it wasn't sent. Nothing was sent."
        }
      },
      {
        name: "a passkey that isn't the account's",
        error: new SignatureRejected({ reason: "unknownPasskey" }),
        expected: {
          outcome: "failed",
          text: "This passkey isn't one of your account's, so the trade wasn't sent. Nothing was sent."
        }
      },
      {
        name: "a signature the server didn't accept",
        error: new SignatureRejected({ reason: "challenge" }),
        expected: {
          outcome: "failed",
          text: "Your passkey's signature wasn't accepted, so the trade wasn't sent. Nothing was sent. Try again."
        }
      },
      {
        name: "a trade that moved on while it was signed",
        error: new Conflict({ reason: "intentClosed" }),
        expected: {
          outcome: "failed",
          text: "The trade changed while you signed it, so it wasn't sent. Nothing was sent."
        }
      },
      {
        name: "Base not answering",
        error: new Unavailable({ dependency: "chain", retryAfterSeconds: null }),
        expected: {
          outcome: "failed",
          text: "We couldn't reach Base just now. Nothing changed, so try again in a moment."
        }
      },
      {
        name: "no answer after Face ID",
        error: new TypeError("Failed to fetch"),
        expected: {
          outcome: "unknown",
          text:
            "We didn't hear back after Face ID, so we can't tell yet whether the trade went through. Check Activity before you try again."
        }
      }
    ]
  )("$name", ({ error, expected }) => {
    assert.deepStrictEqual(confirmProblem(error, { what: "The trade", nothing: "Nothing was sent." }), expected)
  })

  it("a refusal of the confirm's own, in its words", () => {
    const known = (error: unknown) => error instanceof RangeError ? "Too much." : null

    assert.deepStrictEqual(
      confirmProblem(new RangeError("over"), { what: "The trade", nothing: "Nothing was sent.", known }),
      { outcome: "failed", text: "Too much." }
    )
  })
})
