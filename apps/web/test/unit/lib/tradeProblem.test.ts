import { InsufficientCash } from "@bluechip/domain/Errors"
import { assert, describe, it } from "@effect/vitest"
import type { ConfirmProblem } from "../../../src/lib/confirmProblem.ts"
import { PasskeyFailed } from "../../../src/lib/passkey.ts"
import { tradeConfirmProblem, tradeProblem } from "../../../src/lib/tradeProblem.ts"

describe("tradeProblem", () => {
  it.each<{ name: string; error: unknown; expected: string }>(
    [
      {
        name: "too little cash",
        error: new InsufficientCash({ available: BigInt(12_500_000) }),
        expected: "You have $12.50 in cash."
      },
      {
        name: "no answer while preparing, before anything was signed",
        error: new TypeError("Failed to fetch"),
        expected: "Face ID didn't finish, or the request couldn't be sent. Nothing was bought."
      }
    ]
  )("$name", ({ error, expected }) => {
    assert.strictEqual(tradeProblem(error, "buy"), expected)
  })
})

describe("tradeConfirmProblem", () => {
  it.each<{ name: string; error: unknown; expected: ConfirmProblem }>(
    [
      {
        name: "Face ID closed",
        error: new PasskeyFailed({ cause: new DOMException("closed", "AbortError") }),
        expected: { outcome: "cancelled", text: "You cancelled Face ID. Nothing was sold." }
      },
      {
        name: "a refusal of the trade's own, after Face ID",
        error: new InsufficientCash({ available: BigInt(12_500_000) }),
        expected: { outcome: "failed", text: "You have $12.50 in cash." }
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
    assert.deepStrictEqual(tradeConfirmProblem(error, "sell"), expected)
  })
})
