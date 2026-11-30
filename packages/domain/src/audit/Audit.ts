/**
 * The audit log: every action taken for a user, by anyone or anything, through what, and whether it was allowed. Each
 * user's entries form a hash chain (`hash = sha256(prevHash ‖ canonical(entry))`), so a later edit, deletion or
 * insertion breaks it where a daily check walks it. The canonical form lives here, so the server that writes entries
 * and the tests that check them hash the same bytes.
 *
 * @since 0.0.0
 */
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Schema from "effect/Schema"
import { AuditEventId, UserId } from "../Ids.ts"

/**
 * Who acted: you, one of your agents (its key), an automation, the assistant, bluechip itself, a bluechip admin, or
 * support (which only ever views).
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const Actor = Schema.Literals(["user", "agent", "automation", "assistant", "system", "admin", "support"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type Actor = typeof Actor.Type

/**
 * Through what: the web app, Telegram, the assistant, the API, a schedule, or the admin console.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const Via = Schema.Literals(["web", "telegram", "assistant", "api", "schedule", "admin"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type Via = typeof Via.Type

/**
 * Whether it happened: allowed, refused (a policy, a limit or a switch said no: `reason`), or failed.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const Outcome = Schema.Literals(["allowed", "refused", "failed"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type Outcome = typeof Outcome.Type

/**
 * The actions the account's security log shows: signing in, owners added and removed, recoveries, and agents locked
 * and revoked.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const SECURITY_ACTIONS: ReadonlyArray<string> = [
  "auth.signIn",
  "owner.add",
  "owner.remove",
  "recovery.request",
  "recovery.cancel",
  "recovery.complete",
  "agent.lock",
  "agent.revoke"
]

/**
 * The hash before a user's first entry.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const GENESIS_HASH = "0".repeat(64)

/**
 * The client an action came from: a salted, rotated hash of its IP and its user agent's family, never the raw IP.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export const Client = Schema.Struct({ ipHash: Schema.String, userAgent: Schema.String })

/**
 * One audit entry: when, whose account, who acted (and which agent, automation, conversation or admin), through
 * what, the action (`subject.verb`: `trade.submit`, `agent.lock`, `limits.override`), what it acted on, how it ended
 * and why, the request and trace it belongs to, the client, what changed (words, and fields before and after; never
 * secrets or message text), and its place in the user's chain.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export class AuditEntry extends Schema.Class<AuditEntry>("@bluechip/domain/audit/Audit/AuditEntry")({
  id: AuditEventId,
  at: Schema.DateTimeUtc,
  userId: UserId,
  actor: Actor,
  actorId: Schema.NullOr(Schema.String),
  via: Via,
  action: Schema.String.check(Schema.isPattern(/^[a-z][a-zA-Z]*\.[a-zA-Z]+$/)),
  target: Schema.NullOr(Schema.Struct({ type: Schema.String, id: Schema.String })),
  outcome: Outcome,
  reason: Schema.NullOr(Schema.String),
  requestId: Schema.NullOr(Schema.String),
  traceId: Schema.NullOr(Schema.String),
  client: Schema.NullOr(Client),
  summary: Schema.String,
  changes: Schema.NullOr(Schema.Json),
  prevHash: Schema.String,
  hash: Schema.String
}) {}

/**
 * An entry before it's chained: everything but its hashes.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type Unchained = Omit<AuditEntry, "prevHash" | "hash">

const sorted = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(sorted)
  if (value === null || typeof value !== "object") return value
  return Object.fromEntries(
    Object.keys(value).sort().map((key) => [key, sorted((value as Record<string, unknown>)[key])])
  )
}

/**
 * The bytes an entry is hashed in, as text: its fields as JSON with every object's keys in order, times as ISO 8601
 * (UTC, milliseconds), absent values as `null`. Stable across processes and languages.
 *
 * **Example** (Key order doesn't matter)
 *
 * ```ts import.meta.vitest
 * import { canonical } from "@bluechip/domain/audit/Audit"
 * import * as DateTime from "effect/DateTime"
 *
 * canonical({ summary: "Paused", at: DateTime.makeUnsafe(0) } as never)
 * // => '{"at":"1970-01-01T00:00:00.000Z","summary":"Paused"}'
 * ```
 *
 * @stability unstable
 * @category hashing
 * @since 0.0.0
 */
export const canonical = (entry: Unchained): string => {
  const plain: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(entry)) {
    plain[key] = DateTime.isDateTime(value) ? DateTime.formatIso(value) : value ?? null
  }
  return JSON.stringify(sorted(plain))
}

// The domain compiles against ECMAScript alone (no DOM or Node types); Node and browsers both have Web Crypto and
// `TextEncoder`, typed here as far as hashing needs them.
const platform = globalThis as unknown as {
  readonly crypto: {
    readonly subtle: { readonly digest: (algorithm: "SHA-256", data: Uint8Array) => Promise<ArrayBuffer> }
  }
  readonly TextEncoder: new() => { readonly encode: (text: string) => Uint8Array }
}

/**
 * `sha256(prevHash ‖ canonical(entry))`, as lowercase hex.
 *
 * @stability unstable
 * @category hashing
 * @since 0.0.0
 */
export const chainHash = (prevHash: string, entry: Unchained): Effect.Effect<string> =>
  Effect.promise(async () => {
    const digest = await platform.crypto.subtle.digest(
      "SHA-256",
      new platform.TextEncoder().encode(`${prevHash}${canonical(entry)}`)
    )
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("")
  })

/**
 * Where a user's entries, oldest first, first break their chain: the position of an entry whose `prevHash` isn't the
 * entry before's hash, or whose hash isn't its own; `null` when the chain holds.
 *
 * @stability unstable
 * @category hashing
 * @since 0.0.0
 */
export const firstBreak = (entries: ReadonlyArray<AuditEntry>): Effect.Effect<number | null> =>
  Effect.gen(function*() {
    let previous = GENESIS_HASH
    for (const [index, entry] of entries.entries()) {
      const { hash, prevHash, ...unchained } = entry
      if (prevHash !== previous || hash !== (yield* chainHash(prevHash, unchained))) return index
      previous = hash
    }
    return null
  })
