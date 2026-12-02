import { Conflict, NotFound, SignatureRejected, Unavailable } from "@bluechip/domain/Errors"
import { PasskeyFailed } from "./passkey.ts"
import { passkeyProblem } from "./passkeyProblem.ts"
import { unavailableProblem } from "./unavailableProblem.ts"

/**
 * What a confirm with Face ID came to when it didn't finish: you closed Face ID (`cancelled`), it was refused and
 * nothing was sent (`failed`), or no answer came after Face ID, so it may have gone through (`unknown`).
 */
export interface ConfirmProblem {
  readonly outcome: "cancelled" | "failed" | "unknown"
  readonly text: string
}

/**
 * Why a confirm with Face ID didn't finish, in words. `what` names it ("The trade"), `nothing` says what that left
 * as it was ("Nothing was bought."), and `known` words the refusals of its own (a trade's cash or price check).
 * Every refusal the server names sent nothing; anything else after Face ID (the connection dropped, an answer that
 * couldn't be read) may have been sent, so it says to look at Activity before trying again.
 */
export const confirmProblem = (
  error: unknown,
  { what, nothing, known }: {
    readonly what: string
    readonly nothing: string
    readonly known?: ((error: unknown) => string | null) | undefined
  }
): ConfirmProblem => {
  if (error instanceof PasskeyFailed) {
    const passkey = passkeyProblem(error, nothing)
    return { outcome: passkey.cancelled ? "cancelled" : "failed", text: passkey.text }
  }

  const failed = (text: string): ConfirmProblem => ({ outcome: "failed", text })
  if (error instanceof NotFound) return failed(`${what} ran out before it was signed, so it wasn't sent. ${nothing}`)
  if (error instanceof SignatureRejected) {
    return failed(
      error.reason === "unknownPasskey" ?
        `This passkey isn't one of your account's, so ${lowerFirst(what)} wasn't sent. ${nothing}` :
        `Your passkey's signature wasn't accepted, so ${lowerFirst(what)} wasn't sent. ${nothing} Try again.`
    )
  }
  if (error instanceof Conflict) {
    return failed(`${what} changed while you signed it, so it wasn't sent. ${nothing}`)
  }
  if (error instanceof Unavailable) return failed(unavailableProblem(error))

  const own = known?.(error) ?? null
  if (own !== null) return failed(own)

  return {
    outcome: "unknown",
    text: `We didn't hear back after Face ID, so we can't tell yet whether ${
      lowerFirst(what)
    } went through. Check Activity before you try again.`
  }
}

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1)
