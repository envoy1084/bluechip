/**
 * An account's public profile, `/u/alice`: opt-in, written as records on its name, and never a dollar amount. Its bio,
 * whether it shows what the account holds (in whole percents), and what anyone sees.
 *
 * @since 0.0.0
 */
import * as Schema from "effect/Schema"
import { AgentNameStatus } from "./AgentName.ts"
import { ROLE_WORDS } from "./reserved/RoleWords.ts"

/**
 * The records a public profile adds to the account's name (ENS text records).
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const ProfileRecords = {
  /** `1` while the profile is public. */
  profile: "bluechip.profile",
  /** `1` while it shows what the account holds. */
  allocation: "bluechip.allocation",
  description: "description",
  url: "url"
} as const

/**
 * The most characters a bio holds.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const BIO_MAX = 160

/**
 * Why a bio can't be saved: too long, reading as bluechip's staff (`official`, `support`), or holding a link.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export const BioProblem = Schema.Literals(["tooLong", "staffWords", "links"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type BioProblem = typeof BioProblem.Type

const LINK = /https?:\/\/|www\.|\b[a-z0-9-]+\.(?:com|io|xyz|net|org|app|co|me|gg|link|ly|to|eth)\b/i

/**
 * A bio as it's saved: spaces collapsed and trimmed, `null` when nothing is left.
 *
 * @stability unstable
 * @category profiles
 * @since 0.0.0
 */
export const normalizeBio = (bio: string | null): string | null => {
  const collapsed = (bio ?? "").replace(/\s+/g, " ").trim()
  return collapsed === "" ? null : collapsed
}

/**
 * What stops a bio being saved, or `null`: one it shows anyone, so nothing in it may pass for bluechip's staff or send
 * people elsewhere.
 *
 * **Example** (Bios)
 *
 * ```ts import.meta.vitest
 * import { bioProblem } from "@bluechip/domain/names/Profile"
 *
 * assert.strictEqual(bioProblem("Long-term, mostly chips."), null)
 * assert.strictEqual(bioProblem("Official bluechip support"), "staffWords")
 * assert.strictEqual(bioProblem("DM me at scam.xyz"), "links")
 * ```
 *
 * @stability unstable
 * @category profiles
 * @since 0.0.0
 */
export const bioProblem = (bio: string): BioProblem | null => {
  if (bio.length > BIO_MAX) return "tooLong"
  const plain = bio.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]/g, "")
  if (ROLE_WORDS.some((word) => plain.includes(word))) return "staffWords"
  return LINK.test(bio) ? "links" : null
}

/**
 * Your profile's settings, as you see them in Settings.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export class ProfileSettings extends Schema.Class<ProfileSettings>("@bluechip/domain/names/Profile/ProfileSettings")({
  /** Whether it's public. */
  public: Schema.Boolean,
  bio: Schema.NullOr(Schema.String),
  /** Whether it shows what the account holds, in whole percents. */
  allocation: Schema.Boolean
}) {}

/**
 * Why a profile's settings weren't saved: the bio breaks a rule, or the account has no name to carry them.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.0
 */
export class ProfileRefused extends Schema.TaggedError<ProfileRefused>("@bluechip/domain/names/Profile/ProfileRefused")(
  "ProfileRefused",
  { reason: Schema.Union([BioProblem, Schema.Literal("noName")]) },
  { httpApiStatus: 422 }
) {}

/**
 * One part of what an account holds: a stock, cash, or the small ones together (`other`), in whole percents.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export class AllocationSlice extends Schema.Class<AllocationSlice>("@bluechip/domain/names/Profile/AllocationSlice")({
  kind: Schema.Literals(["stock", "cash", "other"]),
  /** The stock's symbol, `null` for cash and the rest. */
  symbol: Schema.NullOr(Schema.String),
  percent: Schema.Int
}) {}

/**
 * What a portfolio holds in whole percents adding up to 100 (largest remainders get the rounding): each stock of at
 * least 1%, biggest first, then the ones under 1% together, then cash. An empty portfolio holds nothing.
 *
 * **Example** (Allocation)
 *
 * ```ts import.meta.vitest
 * import { allocationOf } from "@bluechip/domain/names/Profile"
 *
 * // 60.6% NVDA, 39.4% cash
 * allocationOf({ value: 1000n, cash: 394n, holdings: [{ symbol: "NVDA", value: 606n }] }).map((slice) => slice.percent) // => [61, 39]
 * ```
 *
 * @stability unstable
 * @category profiles
 * @since 0.0.0
 */
export const allocationOf = (
  portfolio: {
    readonly value: bigint
    readonly cash: bigint
    readonly holdings: ReadonlyArray<{ readonly symbol: string; readonly value: bigint }>
  }
): ReadonlyArray<AllocationSlice> => {
  if (portfolio.value <= BigInt(0)) return []

  // Shares of the whole in hundredths of a percent, so the rounding is exact.
  const share = (value: bigint) => Number((value * BigInt(10_000)) / portfolio.value)
  const big = portfolio.holdings.filter((holding) => share(holding.value) >= 100)
  const small = portfolio.holdings.filter((holding) => share(holding.value) < 100)
  const parts = [
    ...big.map((holding) => ({
      kind: "stock" as const,
      symbol: holding.symbol as string | null,
      bps: share(holding.value)
    })),
    { kind: "other" as const, symbol: null, bps: small.reduce((sum, holding) => sum + share(holding.value), 0) },
    { kind: "cash" as const, symbol: null, bps: share(portfolio.cash) }
  ]

  const floors = parts.map((part) => Math.floor(part.bps / 100))
  const left = 100 - floors.reduce((sum, floor) => sum + floor, 0)
  const byRemainder = parts.map((part, index) => ({ index, remainder: part.bps % 100 }))
    .sort((a, b) => b.remainder - a.remainder)
  for (const { index } of byRemainder.slice(0, Math.max(0, left))) floors[index]! += 1

  return parts.flatMap((part, index) =>
    floors[index]! === 0 ? [] : [new AllocationSlice({ kind: part.kind, symbol: part.symbol, percent: floors[index]! })]
  )
}

/**
 * One of the account's public agents, as its profile lists it.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export class ProfileAgent extends Schema.Class<ProfileAgent>("@bluechip/domain/names/Profile/ProfileAgent")({
  name: Schema.String,
  label: Schema.String,
  avatar: Schema.String,
  status: AgentNameStatus,
  /** Whether its name's records match what Base holds for it. */
  verified: Schema.Boolean,
  /** Whether it's listed on ERC-8004. */
  listed: Schema.Boolean
}) {}

/**
 * An account's public profile: its name and art, its bio, since when it's on bluechip, what it holds (when it shows
 * that) and its public agents. No dollar amounts.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export class AccountProfile extends Schema.Class<AccountProfile>("@bluechip/domain/names/Profile/AccountProfile")({
  name: Schema.String,
  handle: Schema.String,
  /** The account's address, which its name points to. */
  account: Schema.String,
  avatar: Schema.String,
  header: Schema.String,
  bio: Schema.NullOr(Schema.String),
  /** When the account was made. */
  since: Schema.DateTimeUtc,
  /** What it holds in whole percents, `null` when it doesn't show that or it couldn't be read. */
  allocation: Schema.NullOr(Schema.Array(AllocationSlice)),
  agents: Schema.Array(ProfileAgent)
}) {}
