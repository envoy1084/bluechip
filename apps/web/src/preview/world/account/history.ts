// The account's made-up deposits and withdrawals, newest first.
import type { TransferId, TxHash } from "@bluechip/domain/Ids"
import { Transfer } from "@bluechip/domain/portfolio/Transfer"
import type * as DateTime from "effect/DateTime"
import { ACCOUNT_ADDRESS, type Cast } from "../cast.ts"
import { previewId } from "../ids.ts"
import { OWN_WALLET } from "./notifications.ts"
import { minutesAgo } from "./security.ts"

const DAY = 24 * 60

/** A made-up transaction hash, the same for the same `n`. */
export const txHashOf = (n: number): TxHash => {
  let hex = ""
  for (let index = 0; hex.length < 64; index++) hex += ((n + 1) * 2_654_435_761 * (index + 7)).toString(16).slice(-4)
  return `0x${hex.slice(0, 64)}` as TxHash
}

/** A transfer of `dollars` of USDC, the `n`th of the account. */
export const transferOf = (
  n: number,
  kind: Transfer["kind"],
  dollars: number,
  status: Transfer["status"],
  createdAt: DateTime.Utc
): Transfer =>
  new Transfer({
    id: previewId("transfer", n) as TransferId,
    kind,
    asset: "USDC",
    amount: BigInt(Math.round(dollars * 1_000_000)),
    from: (kind === "deposit" ? OWN_WALLET : ACCOUNT_ADDRESS) as Transfer["from"],
    to: (kind === "deposit" ? ACCOUNT_ADDRESS : OWN_WALLET) as Transfer["to"],
    status,
    txHash: status === "pending" ? null : txHashOf(n),
    createdAt
  })

// Each scenario's money in and out: [kind, dollars, status, days ago].
const TRANSFERS: Readonly<
  Record<Cast["scenario"], ReadonlyArray<readonly [Transfer["kind"], number, Transfer["status"], number]>>
> = {
  newPerson: [],
  starter: [["deposit", 200, "confirmed", 1.4]],
  typical: [
    ["deposit", 2_000, "confirmed", 44],
    ["deposit", 1_000, "confirmed", 12],
    ["withdrawal", 200, "confirmed", 6],
    ["deposit", 500, "confirmed", 5]
  ],
  heavy: [
    ["deposit", 10_000, "confirmed", 200],
    ["deposit", 5_000, "confirmed", 170],
    ["deposit", 5_000, "confirmed", 140],
    ["withdrawal", 1_200, "confirmed", 120],
    ["deposit", 5_000, "confirmed", 110],
    ["deposit", 5_000, "confirmed", 80],
    ["withdrawal", 300, "failed", 61],
    ["withdrawal", 300, "confirmed", 61],
    ["deposit", 5_000, "confirmed", 50],
    ["deposit", 2_500, "confirmed", 20],
    ["withdrawal", 400, "confirmed", 2],
    ["deposit", 1_000, "confirmed", 1],
    ["withdrawal", 750, "pending", 0.007]
  ]
}

/** The deposits and withdrawals a scenario starts with, newest first. */
export const makeTransfers = (cast: Cast, now: Date): Array<Transfer> =>
  TRANSFERS[cast.scenario]
    .map(([kind, dollars, status, daysAgo], index) =>
      transferOf(index + 1, kind, dollars, status, minutesAgo(now, daysAgo * DAY))
    )
    .toReversed()
