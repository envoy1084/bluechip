// A passkey is made on the device before the owner change that adds it is signed, so a change that doesn't go leaves a
// passkey that signs for nothing. The browser is asked to forget it where it can, and the person is told it can go.
import { Conflict, NotFound, SignatureRejected, Unavailable } from "@bluechip/domain/Errors"
import type { RegistrationCredential } from "@bluechip/domain/WebAuthn"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as Schema from "effect/Schema"
import { track } from "./analytics.ts"
import { PasskeyFailed } from "./passkey.ts"

/**
 * A change that didn't go, made with a passkey new on this device, which now signs for nothing: `signalled` when the
 * browser was asked to forget it. Its `cause` is why the change didn't go.
 */
export class PasskeyLeftBehind extends Data.TaggedError("PasskeyLeftBehind")<{
  readonly cause: unknown
  readonly signalled: boolean
}> {}

// Face ID closed or a refusal the server named: nothing was sent, so the new passkey owns nothing. Anything else (no
// answer after Face ID) may have gone through, and the passkey may own the account: it's kept.
const nothingSent = (error: unknown) =>
  error instanceof PasskeyFailed || error instanceof Conflict || error instanceof NotFound ||
  error instanceof SignatureRejected || error instanceof Unavailable

// `PublicKeyCredential.signalUnknownCredential` (WebAuthn Level 3): the passkey manager hides or deletes it. Not every
// browser has it, and the relying party is read from the options the passkey was made with.
const signalUnknown = (options: Record<string, unknown>, credentialId: string): Effect.Effect<boolean> => {
  const rp = Schema.decodeUnknownOption(Schema.Struct({ rp: Schema.Struct({ id: Schema.String }) }))(options)
  const signal: unknown = typeof PublicKeyCredential === "undefined" ?
    undefined :
    (PublicKeyCredential as unknown as Record<string, unknown>)["signalUnknownCredential"]
  if (Option.isNone(rp) || !Predicate.isFunction(signal)) return Effect.succeed(false)

  return Effect.tryPromise(() =>
    Promise.resolve(signal.call(PublicKeyCredential, { rpId: rp.value.rp.id, credentialId }))
  ).pipe(Effect.as(true), Effect.orElseSucceed(() => false))
}

/**
 * Runs `change`, made with the passkey `created` from `options`; when it fails with nothing sent, the browser is asked
 * to forget the passkey, analytics counts it (`passkey_left_behind`), and the failure comes back as a
 * `PasskeyLeftBehind`.
 */
export const forgetIfUnused = (
  step: "add_passkey" | "recovery_key",
  created: { readonly options: Record<string, unknown>; readonly credential: typeof RegistrationCredential.Type }
) =>
<A, E, R>(change: Effect.Effect<A, E, R>): Effect.Effect<A, E | PasskeyLeftBehind, R> =>
  change.pipe(
    Effect.catchIf(nothingSent, (error) =>
      signalUnknown(created.options, created.credential.id).pipe(
        Effect.tap((signalled) => Effect.sync(() => track({ _tag: "passkey_left_behind", step, signalled }))),
        Effect.flatMap((signalled) => Effect.fail(new PasskeyLeftBehind({ cause: error, signalled })))
      ))
  )

/**
 * What to do about a passkey a change left behind, said after why the change didn't go; `null` when it left none.
 * Looks along the error's `cause`s, as a card hands its words on in an `Error`.
 */
export const leftBehindNote = (error: unknown): string | null => {
  let current: unknown = error
  for (let depth = 0; depth < 5 && Predicate.isObject(current); depth++) {
    if (current instanceof PasskeyLeftBehind) {
      return current.signalled ?
        "The new passkey signs for nothing, so your device was asked to forget it. If it still lists it, delete it." :
        "The new passkey is still on your device but signs for nothing. You can delete it from your saved passkeys."
    }
    current = (current as { readonly cause?: unknown }).cause
  }
  return null
}
