import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import type { NameFieldState } from "../../../src/lib/nameField.ts"
import {
  changeAgainText,
  nameFieldText,
  nameOnBaseText,
  refusalText,
  releaseTitle
} from "../../../src/lib/nameWords.ts"

describe("nameFieldText", () => {
  it.each<[string, NameFieldState, string | undefined]>([
    ["idle", { _tag: "idle" }, undefined],
    ["checking", { _tag: "checking", handle: "alice" }, "Checking alice.bchip.eth…"],
    ["available", { _tag: "available", handle: "alice" }, "alice.bchip.eth is free."],
    ["taken", { _tag: "taken", handle: "alice" }, "Someone has this name. Try another."],
    ["yours", { _tag: "yours", handle: "alice" }, "This is your name now."],
    ["unavailable", { _tag: "unavailable", handle: "alice" }, "Names can't be claimed right now. Try again later."],
    [
      "invalid",
      { _tag: "refused", handle: "a b", reason: "invalid" },
      "That has characters names can't use. Try letters, numbers, hyphens or emoji."
    ],
    ["tooShort", { _tag: "refused", handle: "al", reason: "tooShort" }, "Use at least 3 characters."],
    ["tooLong", { _tag: "refused", handle: "a".repeat(21), reason: "tooLong" }, "Use 20 characters or fewer."],
    [
      "dots",
      { _tag: "refused", handle: "a.b", reason: "dots" },
      "Leave out the dots: your name is one word before .bchip.eth."
    ],
    [
      "reserved",
      { _tag: "refused", handle: "nvidia", reason: "reserved" },
      "This one is kept for a stock, a company, a well-known person or bluechip, so no one can pass as them."
    ]
  ])("%s", (_, state, expected) => {
    assert.strictEqual(nameFieldText(state), expected)
  })
})

describe("refusalText", () => {
  it("too soon: the day it can change again, in your zone", () => {
    assert.strictEqual(
      refusalText({ reason: "tooSoon", nextChangeAt: DateTime.makeUnsafe("2027-01-03T23:30:00Z") }, "Asia/Tokyo"),
      "You can change it again on Mon 4 Jan."
    )
  })

  it("too soon without a day: the reason", () => {
    assert.strictEqual(
      refusalText({ reason: "tooSoon", nextChangeAt: null }, "UTC"),
      "You changed your name in the last 30 days."
    )
  })

  it("taken", () => {
    assert.strictEqual(
      refusalText({ reason: "taken", nextChangeAt: null }, "UTC"),
      "Someone has this name. Try another."
    )
  })
})

describe("changeAgainText", () => {
  it("the day in the viewer's zone", () => {
    assert.strictEqual(
      changeAgainText(DateTime.makeUnsafe("2027-01-03T12:00:00Z"), "UTC"),
      "You can change it again on Sun 3 Jan."
    )
  })
})

describe("releaseTitle", () => {
  it("names the name", () => {
    assert.strictEqual(releaseTitle("alice.bchip.eth"), "Release alice.bchip.eth?")
  })
})

describe("nameOnBaseText", () => {
  it.each(
    [
      ["shown", "Wallets and Basescan show your account as alice.bchip.eth."],
      ["notShown", "Wallets and Basescan can show your account as alice.bchip.eth. It takes one Face ID."],
      ["unknown", "Wallets and Basescan can show your account as alice.bchip.eth. It takes one Face ID."],
      ["showing", "It shows as soon as Base has it, in a few seconds."],
      ["checking", undefined]
    ] as const
  )("%s", (status, expected) => {
    assert.strictEqual(nameOnBaseText(status, "alice.bchip.eth"), expected)
  })
})
