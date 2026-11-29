import { agentNonceKey, laneOf, OWNER_NONCE_KEY } from "@bluechip/chain/account/Lanes"
import { assert, describe, it } from "@effect/vitest"

// Kernel's nonce key for Smart Sessions: mode 0x00, validator type 0x01, the validator (0x26e6…6e80), 2 lane bytes.
const SMART_SESSION_KEY = BigInt("0x000126e62071c25f003ba503898e0d716cd98cef6e800000")

describe("agentNonceKey", () => {
  it.each([
    { lane: 0, expected: SMART_SESSION_KEY },
    { lane: 1, expected: SMART_SESSION_KEY + BigInt(1) },
    { lane: 65_535, expected: SMART_SESSION_KEY + BigInt(65_535) }
  ])("lane $lane", ({ expected, lane }) => {
    assert.strictEqual(agentNonceKey(lane), expected)
  })

  it.each([-1, 65_536, 1.5])("throws on lane %s", (lane) => {
    assert.throws(() => agentNonceKey(lane), `lane ${lane} isn't 0 to 65535`)
  })
})

describe("laneOf", () => {
  it.each([
    { name: "lane 0", key: SMART_SESSION_KEY, expected: 0 },
    { name: "lane 65535", key: SMART_SESSION_KEY + BigInt(65_535), expected: 65_535 },
    { name: "the owner's key", key: OWNER_NONCE_KEY, expected: undefined },
    { name: "another validator's key", key: SMART_SESSION_KEY + (BigInt(1) << BigInt(16)), expected: undefined }
  ])("$name", ({ expected, key }) => {
    assert.strictEqual(laneOf(key), expected)
  })
})
