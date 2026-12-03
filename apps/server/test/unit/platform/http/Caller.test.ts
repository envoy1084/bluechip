import { assert, describe, it } from "@effect/vitest"
import { clientAddress } from "../../../../src/platform/http/Caller.ts"

describe("clientAddress", () => {
  it.each(
    [
      { name: "no header", forwardedFor: undefined, hops: 1, expected: "10.0.0.9" },
      { name: "Traefik's one entry", forwardedFor: "203.0.113.7", hops: 1, expected: "203.0.113.7" },
      {
        name: "a claimed entry left of Traefik's",
        forwardedFor: "1.2.3.4, 203.0.113.7",
        hops: 1,
        expected: "203.0.113.7"
      },
      {
        name: "behind Cloudflare and Traefik",
        forwardedFor: "1.2.3.4, 203.0.113.7, 172.70.1.1",
        hops: 2,
        expected: "203.0.113.7"
      },
      { name: "fewer entries than hops", forwardedFor: "203.0.113.7", hops: 2, expected: "203.0.113.7" },
      { name: "no trusted proxy", forwardedFor: "203.0.113.7", hops: 0, expected: "10.0.0.9" },
      { name: "an empty header", forwardedFor: " , ", hops: 1, expected: "10.0.0.9" }
    ] as const
  )("$name", ({ expected, forwardedFor, hops }) => {
    assert.strictEqual(clientAddress(forwardedFor, "10.0.0.9", hops), expected)
  })
})
