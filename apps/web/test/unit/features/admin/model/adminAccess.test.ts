import { assert, describe, it } from "@effect/vitest"
import { changeBlocked, roleLabel } from "../../../../../src/features/admin/model/adminAccess.ts"

describe("changeBlocked", () => {
  it("an admin: may change", () => {
    assert.strictEqual(changeBlocked("admin"), null)
  })

  it("support: may look, not change", () => {
    assert.strictEqual(changeBlocked("support"), "Support can look, not change")
  })
})

describe("roleLabel", () => {
  it.each([{ role: "admin", expected: "Admin" }, { role: "support", expected: "Support" }] as const)(
    "$role",
    ({ expected, role }) => {
      assert.strictEqual(roleLabel(role), expected)
    }
  )
})
