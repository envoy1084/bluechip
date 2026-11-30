// Who sent a request, as the rate limits and idempotent replies key it: the session (a hash of its cookie, never the
// token itself) and the client's address (the first `x-forwarded-for` hop, which Caddy or the load balancer sets).
import { sessionCookie } from "@bluechip/domain/Auth"
import type * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as Option from "effect/Option"
import { createHash } from "node:crypto"

/** A request's caller: its session's hash, if it has one, and its address. */
export interface Caller {
  readonly session: string | null
  readonly address: string
}

/** The caller of `request`. */
export const callerOf = (request: HttpServerRequest.HttpServerRequest): Caller => {
  const token = request.cookies[sessionCookie.key]
  const forwarded = request.headers["x-forwarded-for"]?.split(",")[0]?.trim()
  return {
    session: token === undefined || token === "" ? null : createHash("sha256").update(token).digest("hex").slice(0, 32),
    address: forwarded !== undefined && forwarded !== ""
      ? forwarded
      : Option.getOrElse(request.remoteAddress, () => "unknown")
  }
}
