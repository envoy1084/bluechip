import type { RequestId } from "@bluechip/domain/Ids"
import * as Atom from "effect/reactivity/Atom"

/** Which cash dialog is open: adding cash, withdrawing it, or neither. Any page can open one. */
export const cashDialogAtom = Atom.make<"add" | "withdraw" | null>(null)

/**
 * A withdrawal to fill in when the Withdraw dialog opens (a link's `to` and amount in USDC's 6 decimals), with the
 * request id that prepares it once; taken once.
 */
export const withdrawPrefillAtom = Atom.make<
  { readonly to: string; readonly amount: bigint; readonly requestId: RequestId } | null
>(null)
