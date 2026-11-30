// What never leaves in a log line: an account's address, a URL's path and query (RPC and API URLs carry their
// provider's key there, and viem's errors quote them), and bearer tokens. Hashes of transactions and operations stay:
// they're public, and what a line is about.
import * as Cause from "effect/Cause"
import * as Logger from "effect/Logger"

const URL = /\b(https?|wss?):\/\/([^/\s"'?#]+)[^\s"'<>]*/g
const ADDRESS = /\b0x[0-9a-fA-F]{40}(?![0-9a-fA-F])/g
const BEARER = /\bBearer\s+[A-Za-z0-9._~+/-]+=*/g

/** `text` with addresses, URLs' paths and queries, and bearer tokens taken out. */
export const redactText = (text: string): string =>
  text
    .replace(URL, (_, scheme: string, host: string) => `${scheme}://${host}/[redacted]`)
    .replace(ADDRESS, "[address]")
    .replace(BEARER, "Bearer [redacted]")

const redactValue = (value: unknown, depth = 0): unknown => {
  if (typeof value === "string") return redactText(value)
  if (depth > 6 || value === null || typeof value !== "object") return value
  if (value instanceof Error) return new Error(redactText(value.message))
  if (Array.isArray(value)) return value.map((item) => redactValue(item, depth + 1))
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, redactValue(item, depth + 1)]))
}

/** `logger`, given every message and cause redacted (`redactText`). */
export const redacting = <Output>(logger: Logger.Logger<unknown, Output>): Logger.Logger<unknown, Output> =>
  Logger.make((options) =>
    logger.log({
      ...options,
      message: redactValue(options.message),
      // A cause's errors quote what failed (an RPC URL among them): it's kept as its redacted rendering.
      cause: options.cause.reasons.length === 0
        ? options.cause
        : Cause.die(new Error(redactText(Cause.pretty(options.cause))))
    })
  )
