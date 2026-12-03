import { assert, describe, it } from "@effect/vitest"
import { redactAttribute } from "../../../../src/platform/telemetry/BluechipTracer.ts"

describe("redactAttribute", () => {
  it.each(
    [
      {
        key: "url.full",
        value: "https://base-mainnet.g.alchemy.com/v2/alchemy-key",
        expected: "https://base-mainnet.g.alchemy.com/[redacted]"
      },
      { key: "url.path", value: "/v2/alchemy-key", expected: "[redacted]" },
      { key: "url.query", value: "apikey=secret", expected: "[redacted]" },
      { key: "url.scheme", value: "https", expected: "https" },
      { key: "server.address", value: "base-mainnet.g.alchemy.com", expected: "base-mainnet.g.alchemy.com" },
      { key: "http.route", value: "/api/trades/:id", expected: "/api/trades/:id" }
    ] as const
  )("$key", ({ expected, key, value }) => {
    assert.strictEqual(redactAttribute(key, value), expected)
  })
})
