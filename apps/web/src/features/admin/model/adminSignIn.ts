// Why an admin's sign-in or enrollment didn't finish, in words: the server refused the passkey or the invite, the
// prompt was cancelled, or something else got in the way.
import { passkeyProblem } from "../../../lib/passkeyProblem.ts"

/** What to say, and whether it's a quiet note (a cancelled prompt) rather than a problem. */
export interface AdminPasskeyProblem {
  readonly quiet: boolean
  readonly text: string
}

const REFUSED: Readonly<Record<"signIn" | "enroll", string>> = {
  signIn: "That passkey isn't an admin's. Use the one you set up from your invite.",
  enroll: "This invite has been used or has expired. Ask for a new one: each works once, for 24 hours."
}

/** Why `step` didn't finish, from what it failed with. */
export const adminPasskeyProblem = (error: unknown, step: "signIn" | "enroll"): AdminPasskeyProblem => {
  if (
    typeof error === "object" && error !== null && (error as { readonly _tag?: unknown })._tag === "SignatureRejected"
  ) {
    return { quiet: false, text: REFUSED[step] }
  }
  const problem = passkeyProblem(error, step === "signIn" ? "You're not signed in." : "No passkey was saved.")
  return { quiet: problem.cancelled, text: problem.text }
}
