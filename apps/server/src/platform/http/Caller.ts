// Who sent a request, as the rate limits, idempotent replies and the audit log key it: the session (a hash of its
// cookie, never the token itself) and the client's address. The address is the `x-forwarded-for` entry the nearest
// trusted proxy wrote: `TRUSTED_PROXY_HOPS` proxies append to the header (1 by default, Traefik, which drops what an
// untrusted client sent and writes the address it saw), so entries left of them are whatever the client claimed. 0
// trusts no header and takes the socket's address.
import { sessionCookie } from "@bluechip/domain/Auth"
import * as Cache from "effect/Cache"
import * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import type * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import { createHash } from "node:crypto"

/** A request's caller: its session's hash, if it has one, and its address. */
export interface Caller {
  readonly session: string | null
  readonly address: string
}

/**
 * The client's address from `x-forwarded-for` (`forwardedFor`) behind `hops` trusted proxies, each of which appends
 * the address it saw: the entry `hops` from the right, or the leftmost when there are fewer. With no header, or no
 * trusted proxy, the socket's address (`remote`).
 */
export const clientAddress = (forwardedFor: string | undefined, remote: string, hops: number): string => {
  if (hops <= 0 || forwardedFor === undefined) return remote
  const entries = forwardedFor.split(",").map((entry) => entry.trim()).filter((entry) => entry !== "")
  if (entries.length === 0) return remote
  return entries[Math.max(0, entries.length - hops)]!
}

/**
 * Whether a session cookie's token names a live session. A port: the auth module answers it, so the platform's
 * middlewares key a caller by a session only once it is real.
 */
export class LiveSessions extends Context.Service<LiveSessions, {
  readonly isLive: (token: string) => Effect.Effect<boolean>
}>()("@bluechip/server/LiveSessions") {}

// A session is checked at most every 30 seconds per token, not on every request.
const LIVE_SESSION_TTL = "30 seconds"

/** The callers of requests: their address, and their session once it is known to be live. */
export class Callers extends Context.Service<Callers, {
  /** The caller as the request says, its session unchecked: for keys a caller can only collide with themselves. */
  readonly claimed: (request: HttpServerRequest.HttpServerRequest) => Caller
  /** The caller, its session only when the cookie names a live one: for limits a made-up cookie mustn't dodge. */
  readonly verified: (request: HttpServerRequest.HttpServerRequest) => Effect.Effect<Caller>
}>()("@bluechip/server/Callers") {
  static readonly layer = Layer.effect(
    Callers,
    Effect.gen(function*() {
      const hops = yield* Config.Int("TRUSTED_PROXY_HOPS").pipe(Config.withDefault(1))
      const sessions = yield* LiveSessions
      const live = yield* Cache.make({
        lookup: (token: string) => sessions.isLive(token).pipe(Effect.catchCause(() => Effect.succeed(false))),
        capacity: 10_000,
        timeToLive: LIVE_SESSION_TTL
      })

      const claimed = (request: HttpServerRequest.HttpServerRequest): Caller => {
        const token = request.cookies[sessionCookie.key]
        return {
          session: token === undefined || token === "" ?
            null :
            createHash("sha256").update(token).digest("hex").slice(0, 32),
          address: clientAddress(
            request.headers["x-forwarded-for"],
            Option.getOrElse(request.remoteAddress, () => "unknown"),
            hops
          )
        }
      }

      const verified = Effect.fnUntraced(function*(request: HttpServerRequest.HttpServerRequest) {
        const caller = claimed(request)
        if (caller.session === null) return caller
        const isLive = yield* Cache.get(live, request.cookies[sessionCookie.key]!)
        return isLive ? caller : { session: null, address: caller.address }
      })

      return Callers.of({ claimed, verified })
    })
  )
}
