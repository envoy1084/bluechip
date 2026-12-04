import { AgentProfile } from "@bluechip/domain/names/AgentName"
import { assert, describe, it } from "@effect/vitest"
import {
  checkSummary,
  explorerAddressUrl,
  lockedText,
  profileRows
} from "../../../../../src/features/agentProfile/model/profile.ts"

const PROFILE = new AgentProfile({
  name: "momentum.alice.bchip.eth",
  label: "momentum.alice",
  accountName: "alice.bchip.eth",
  account: "0x00000000000000000000000000000000000000a1",
  sessionKey: "0x00000000000000000000000000000000000000b2",
  chainId: 8453,
  status: "active",
  lockedUntil: "2027-02-22T10:00:00.000Z",
  rules: "v0",
  guard: "0x00000000000000000000000000000000000000c3",
  config: "0x00000000000000000000000000000000000000d4",
  terms: "0x0000000000000000000000000000000000000000000000000000000000000e5",
  permission: "0x0000000000000000000000000000000000000000000000000000000000000f6",
  avatar: "https://api.bluechip.markets/art/butterfly/x.png",
  header: "https://api.bluechip.markets/art/header/x.png",
  check: { status: "verified", mismatch: null },
  accountProfile: false,
  public: true,
  can: ["Buys Apple and Nvidia"],
  never: ["Sells"],
  specVerified: true,
  erc8004: null,
  reputation: null
})

describe("explorerAddressUrl", () => {
  it.each([
    { name: "Base", chainId: 8453, expected: "https://basescan.org/address/0xabc" },
    { name: "Base Sepolia", chainId: 84532, expected: "https://sepolia.basescan.org/address/0xabc" }
  ])("$name", ({ chainId, expected }) => {
    assert.strictEqual(explorerAddressUrl(chainId, "0xabc"), expected)
  })
})

describe("profileRows", () => {
  it("every value, linked where it's an address", () => {
    assert.deepStrictEqual(
      profileRows(PROFILE).map((row) => [row.label, row.value, row.href ?? null, row.mismatch ?? false]),
      [
        ["Account address", PROFILE.account, `https://basescan.org/address/${PROFILE.account}`, false],
        ["Session key", PROFILE.sessionKey, `https://basescan.org/address/${PROFILE.sessionKey}`, false],
        ["Configuration", PROFILE.config, `https://basescan.org/address/${PROFILE.config}`, false],
        ["Terms", PROFILE.terms, null, false],
        ["Guard", PROFILE.guard, `https://basescan.org/address/${PROFILE.guard}`, false],
        ["Rules engine", "v0", null, false]
      ]
    )
  })

  it("the terms that disagree with the chain are marked", () => {
    const rows = profileRows(new AgentProfile({ ...PROFILE, check: { status: "mismatch", mismatch: "terms" } }))
    assert.deepStrictEqual(rows.filter((row) => row.mismatch === true).map((row) => row.label), ["Terms"])
  })
})

describe("checkSummary", () => {
  it.each([
    {
      name: "verified",
      check: { status: "verified", mismatch: null } as const,
      expected: "Its records match what Base holds for its session, so Base enforces the limits they point to."
    },
    {
      name: "the configuration disagrees",
      check: { status: "mismatch", mismatch: "config" } as const,
      expected:
        "Its configuration record doesn't match what Base holds for its session. Don't rely on this name's records."
    },
    {
      name: "unreadable",
      check: { status: "unreadable", mismatch: null } as const,
      expected: "Base or its records couldn't be read just now. Try again in a moment."
    }
  ])("$name", ({ check, expected }) => {
    assert.strictEqual(checkSummary(check), expected)
  })
})

describe("lockedText", () => {
  it.each([
    {
      name: "locked",
      status: "active" as const,
      lockedUntil: PROFILE.lockedUntil,
      expected: "Rules locked until Mon 22 Feb"
    },
    {
      name: "ran out",
      status: "expired" as const,
      lockedUntil: PROFILE.lockedUntil,
      expected: "Its rules ran out on Mon 22 Feb"
    },
    { name: "no lock", status: "active" as const, lockedUntil: null, expected: null }
  ])("$name", ({ expected, lockedUntil, status }) => {
    assert.strictEqual(lockedText({ status, lockedUntil }, "UTC"), expected)
  })
})
