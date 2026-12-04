import { assert, describe, it } from "@effect/vitest"
import { safeReturnPath } from "../../../src/lib/returnPath.ts"

describe("safeReturnPath", () => {
  it.each([
    { name: "a page of the app", path: "/agents/new?copy=momentum.alice", expected: "/agents/new?copy=momentum.alice" },
    { name: "another site", path: "https://example.com/", expected: null },
    { name: "another site, protocol-relative", path: "//example.com/", expected: null },
    { name: "the welcome pages", path: "/welcome/eligibility", expected: null },
    { name: "the old sign-in page", path: "/signin", expected: null }
  ])("$name", ({ expected, path }) => {
    assert.strictEqual(safeReturnPath(path), expected)
  })
})
