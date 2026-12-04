/**
 * An account's name under `bchip.eth`: what the API says about it, why a handle can't be claimed, the records bluechip
 * keeps on a name, and how often it may change.
 *
 * @since 0.0.0
 */
import * as DateTime from "effect/DateTime"
import * as Schema from "effect/Schema"
import { SigningRequestId } from "../Ids.ts"
import { CeremonyOptions } from "../WebAuthn.ts"
import { HandleProblem } from "./Handle.ts"

/**
 * The parent every name is under, on mainnet and Sepolia alike.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const NAME_PARENT = "bchip.eth"

/**
 * The days after a change before the name can change again.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const NAME_CHANGE_DAYS = 30

/**
 * The text records bluechip writes on a name: what it is (`account`) and when it was claimed.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const NameRecords = {
  kind: "bluechip.kind",
  changedAt: "bluechip.changedAt"
} as const

/**
 * Whether a handle can be claimed: `available`, `taken` by someone now, or a rule it breaks.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export const HandleStatus = Schema.Union([Schema.Literals(["available", "taken"]), HandleProblem])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type HandleStatus = typeof HandleStatus.Type

/**
 * A handle checked: as ENSIP-15 normalised it (what would be claimed), and its status.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export class HandleCheck extends Schema.Class<HandleCheck>("@bluechip/domain/names/Name/HandleCheck")({
  handle: Schema.String,
  status: HandleStatus
}) {}

/**
 * The account's name: `alice.bchip.eth`, its handle, when it was claimed and when it may change again (`null` once it
 * may).
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export class AccountName extends Schema.Class<AccountName>("@bluechip/domain/names/Name/AccountName")({
  name: Schema.String,
  handle: Schema.String,
  changedAt: Schema.DateTimeUtc,
  nextChangeAt: Schema.NullOr(Schema.DateTimeUtc)
}) {}

/**
 * Why a claim was refused: the handle breaks a rule or is taken, or the name changed within the last
 * {@link NAME_CHANGE_DAYS} days (`tooSoon`).
 *
 * @stability unstable
 * @category errors
 * @since 0.0.0
 */
export class NameRefused extends Schema.TaggedError<NameRefused>("@bluechip/domain/names/Name/NameRefused")(
  "NameRefused",
  {
    reason: Schema.Union([Schema.Literals(["taken", "tooSoon"]), HandleProblem]),
    nextChangeAt: Schema.NullOr(Schema.DateTimeUtc)
  },
  { httpApiStatus: 409 }
) {}

/**
 * When a name claimed at `changedAt` may change again, or `null` when it already may.
 *
 * **Example** (The cooldown)
 *
 * ```ts import.meta.vitest
 * import * as DateTime from "effect/DateTime"
 * import { nextChangeAt } from "@bluechip/domain/names/Name"
 *
 * const claimed = DateTime.makeUnsafe("2026-12-01T00:00:00Z")
 * assert.deepStrictEqual(nextChangeAt(claimed, DateTime.makeUnsafe("2026-12-02T00:00:00Z")), DateTime.makeUnsafe("2026-12-31T00:00:00Z"))
 * assert.strictEqual(nextChangeAt(claimed, DateTime.makeUnsafe("2026-12-31T00:00:00Z")), null)
 * ```
 *
 * @stability unstable
 * @category rules
 * @since 0.0.0
 */
export const nextChangeAt = (changedAt: DateTime.Utc, now: DateTime.Utc): DateTime.Utc | null => {
  const next = DateTime.add(changedAt, { days: NAME_CHANGE_DAYS })
  return DateTime.isLessThanOrEqualTo(next, now) ? null : next
}

/**
 * Whether the account shows as its name on Base (its ENSIP-19 primary name): `shown`, `notShown` (no primary name, or
 * an earlier name's), `notOffered` (where names don't carry the account's address on this chain: paper, for now) or
 * `unknown` (ENS didn't answer).
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export const PrimaryNameStatus = Schema.Literals(["shown", "notShown", "notOffered", "unknown"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type PrimaryNameStatus = typeof PrimaryNameStatus.Type

/**
 * Showing the account's name on Base, prepared for an owner passkey to sign: the WebAuthn request (its challenge is
 * the owner operation's hash) and the name it sets.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export class PrimaryNameRequest
  extends Schema.Class<PrimaryNameRequest>("@bluechip/domain/names/Name/PrimaryNameRequest")({
    id: SigningRequestId,
    options: CeremonyOptions,
    name: Schema.String,
    /** Whether this also deploys the account (its first transaction). */
    deploysAccount: Schema.Boolean,
    expiresAt: Schema.DateTimeUtc
  })
{}
