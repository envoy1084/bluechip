import { Conflict } from "@bluechip/domain/Errors"
import type { RegistrationCredential } from "@bluechip/domain/WebAuthn"
import { assert, describe, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import { PasskeyFailed } from "../../../src/lib/passkey.ts"
import { forgetIfUnused, leftBehindNote, PasskeyLeftBehind } from "../../../src/lib/passkeyLeftBehind.ts"

// The passkey made for the change, as the browser hands it back; Node has no `signalUnknownCredential`.
const created = {
  options: { rp: { id: "localhost", name: "bluechip" } },
  credential: { id: "cred-1" } as unknown as typeof RegistrationCredential.Type
}

describe("forgetIfUnused", () => {
  it.effect("a change that went: its answer", () =>
    Effect.gen(function*() {
      const answer = yield* Effect.succeed("added").pipe(forgetIfUnused("add_passkey", created))

      assert.strictEqual(answer, "added")
    }))

  it.effect("Face ID closed on the change: the passkey is left behind", () =>
    Effect.gen(function*() {
      const closed = new PasskeyFailed({ cause: new DOMException("closed", "NotAllowedError") })

      const error = yield* Effect.fail(closed).pipe(forgetIfUnused("add_passkey", created), Effect.flip)

      assert.deepStrictEqual(error, new PasskeyLeftBehind({ cause: closed, signalled: false }))
    }))

  it.effect("a refusal the server named: the passkey is left behind", () =>
    Effect.gen(function*() {
      const refused = new Conflict({ reason: "passkeyBusy" })

      const error = yield* Effect.fail(refused).pipe(forgetIfUnused("recovery_key", created), Effect.flip)

      assert.deepStrictEqual(error, new PasskeyLeftBehind({ cause: refused, signalled: false }))
    }))

  it.effect("no answer after Face ID: the change may have gone, so the passkey is kept", () =>
    Effect.gen(function*() {
      const dropped = new TypeError("Failed to fetch")

      const error = yield* Effect.fail(dropped).pipe(forgetIfUnused("add_passkey", created), Effect.flip)

      assert.strictEqual(error, dropped)
    }))
})

describe("leftBehindNote", () => {
  it.each<{ name: string; error: unknown; expected: string | null }>(
    [
      {
        name: "a passkey the browser was asked to forget",
        error: new PasskeyLeftBehind({ cause: null, signalled: true }),
        expected:
          "The new passkey signs for nothing, so your device was asked to forget it. If it still lists it, delete it."
      },
      {
        name: "a passkey the browser couldn't be asked to forget",
        error: new PasskeyLeftBehind({ cause: null, signalled: false }),
        expected:
          "The new passkey is still on your device but signs for nothing. You can delete it from your saved passkeys."
      },
      {
        name: "behind a card's own words",
        error: new Error("Nothing changed.", { cause: new PasskeyLeftBehind({ cause: null, signalled: false }) }),
        expected:
          "The new passkey is still on your device but signs for nothing. You can delete it from your saved passkeys."
      },
      { name: "a change that left no passkey", error: new Conflict({ reason: "passkeyBusy" }), expected: null }
    ]
  )("$name", ({ error, expected }) => {
    assert.strictEqual(leftBehindNote(error), expected)
  })
})
