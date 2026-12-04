// The preview world's names under bchip.eth: yours (typical and heavy have one, a new person and a starter don't) and
// the handles taken now, by someone else or by you.
import { AccountName, NAME_PARENT, nextChangeAt, type PrimaryNameStatus } from "@bluechip/domain/names/Name"
import * as DateTime from "effect/DateTime"
import type { Cast } from "./cast.ts"

export interface NamesSlice {
  /** Yours, `null` without one. */
  mine: AccountName | null
  /** Every handle someone has now, yours included. */
  taken: Set<string>
  /** Whether your account shows as your name on Base. */
  primary: PrimaryNameStatus
}

/** Someone else's: free-looking handles the field finds taken. */
const OTHERS = ["alice", "bob", "alex", "sam", "jordan", "moonshot", "tothemoon"]

/** Your name: `handle`, claimed at `changedAt`, as of `now`. */
export const accountNameOf = (handle: string, changedAt: DateTime.Utc, now: DateTime.Utc): AccountName =>
  new AccountName({
    name: `${handle}.${NAME_PARENT}`,
    handle,
    changedAt,
    nextChangeAt: nextChangeAt(changedAt, now)
  })

export const makeNames = (cast: Cast, now: Date): NamesSlice => {
  const at = DateTime.fromDateUnsafe(now)
  // Typical's was claimed 12 days ago, so it can't change yet; heavy's two months ago, so it can.
  const mine = cast.scenario === "typical" ?
    accountNameOf("bluefin", DateTime.subtract(at, { days: 12 }), at) :
    cast.scenario === "heavy" ?
    accountNameOf("longview", DateTime.subtract(at, { days: 61 }), at) :
    null

  // Typical's shows on Base; heavy's was never set.
  const primary = cast.scenario === "typical" ? "shown" : "notShown"
  return { mine, taken: new Set([...OTHERS, ...(mine === null ? [] : [mine.handle])]), primary }
}
