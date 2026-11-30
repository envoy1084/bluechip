import { assert, describe, it } from "@effect/vitest"
import { redactText } from "../../../src/config/Redaction.ts"

describe("redactText", () => {
  it.each([
    {
      name: "an RPC URL with its key",
      text: "HTTP request failed. URL: https://base-mainnet.g.alchemy.com/v2/sk_live_123",
      expected: "HTTP request failed. URL: https://base-mainnet.g.alchemy.com/[redacted]"
    },
    {
      name: "a WebSocket URL with a query",
      text: "socket closed: wss://base.example.com/ws?apikey=abc",
      expected: "socket closed: wss://base.example.com/[redacted]"
    },
    {
      name: "an account's address",
      text: "account 0x52908400098527886E0F7030069857D2E4169EE7 has no lane left",
      expected: "account [address] has no lane left"
    },
    {
      name: "a transaction hash, kept",
      text: "tx 0x5c504ed432cb51138bcf09aa5e8a410dd4a1e204ef84bfed1be16dfba1b22060 reverted",
      expected: "tx 0x5c504ed432cb51138bcf09aa5e8a410dd4a1e204ef84bfed1be16dfba1b22060 reverted"
    },
    {
      name: "a bearer token",
      text: "Authorization: Bearer eyJhbGciOi.payload.sig",
      expected: "Authorization: Bearer [redacted]"
    },
    { name: "plain words", text: "Intent intent_01 step failed", expected: "Intent intent_01 step failed" }
  ])("$name", ({ expected, text }) => {
    assert.strictEqual(redactText(text), expected)
  })
})
