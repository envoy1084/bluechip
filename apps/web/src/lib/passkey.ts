import type { AuthenticationCredential, RegistrationCredential } from "@bluechip/domain/WebAuthn"
import { startAuthentication, startRegistration } from "@simplewebauthn/browser"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import { track } from "./analytics.ts"
import { passkeyFailureReason } from "./passkeyProblem.ts"

// The browser's WebAuthn JSON and the domain schemas describe the same objects (SimpleWebAuthn types its extension
// outputs as an interface, the schema as a record); the server decodes and checks every field.
export const ceremonyOptions = <A>(options: Record<string, unknown>) => options as A
const asCredential = <A>(credential: object) => credential as unknown as A

/**
 * A passkey prompt that didn't finish, with the browser's error as its `cause`: nothing was signed, so nothing was
 * sent. Told apart from a request that failed after Face ID, whose outcome may not be known.
 */
export class PasskeyFailed extends Data.TaggedError("PasskeyFailed")<{ readonly cause: unknown }> {}

const prompt = <A>(run: () => Promise<A>) =>
  Effect.tryPromise({ try: run, catch: (cause) => new PasskeyFailed({ cause }) })

// Every prompt that fails says why to analytics; the error goes on to the screen that shows it.
const reportFailure = (step: "create" | "get") => (error: unknown) =>
  Effect.sync(() => {
    const reason = passkeyFailureReason(error)
    if (reason !== null) track({ _tag: "passkey_prompt_failed", step, reason })
  })

/** Asks the account's passkey (Face ID / Touch ID) to sign what the server prepared, from its WebAuthn options. */
export const signWithPasskey = (options: Record<string, unknown>) =>
  prompt(() => startAuthentication({ optionsJSON: ceremonyOptions(options) })).pipe(
    Effect.tapError(reportFailure("get")),
    Effect.map((credential) => asCredential<typeof AuthenticationCredential.Type>(credential))
  )

/** Makes a new passkey (on this device, another one by its QR code, or a hardware key) from the server's options. */
export const createPasskey = (options: Record<string, unknown>) =>
  prompt(() => startRegistration({ optionsJSON: ceremonyOptions(options) })).pipe(
    Effect.tapError(reportFailure("create")),
    Effect.map((credential) => asCredential<typeof RegistrationCredential.Type>(credential))
  )
