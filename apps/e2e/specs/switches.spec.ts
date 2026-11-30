import { addAdmin } from "../fixtures/admins.ts"
import { expect, test } from "../fixtures/test.ts"
import { enrolled } from "../utils/admin.ts"

// Switches are bluechip's, for everyone: these run alone, after the rest (`@chain`), and turn back on what they turn
// off.
test.describe("a switch's banner", () => {
  test("an admin pauses trading in one stock with a reason, and every signed-in page says so", {
    tag: "@chain"
  }, async ({ browser, page, request, user: _user }) => {
    const admin = await addAdmin(request, "admin")
    const consolePage = await enrolled(browser, admin)
    try {
      await consolePage.goto("/admin/switches")
      await consolePage.getByRole("switch", { name: "Trading on" }).click()
      await consolePage.getByRole("textbox", { name: "Stocks" }).fill("SNDK")
      await consolePage.getByRole("textbox", { name: "Why turn off trading?" }).fill("Sandisk's price feed is late.")
      await consolePage.getByRole("button", { name: "Turn off" }).click()
      await expect(consolePage.getByRole("row", { name: /^Trading Off/ })).toContainText(
        "Sandisk's price feed is late."
      )

      await page.goto("/home")

      const banner = page.getByRole("status").filter({ hasText: "Trading in Sandisk is paused" })
      await expect(banner).toContainText(
        "Sandisk's price feed is late. Those trades wait until it's back. Everything else trades as usual."
      )
      await page.goto("/portfolio")
      await expect(banner).toBeVisible()
    } finally {
      await admin.setSwitch("trading", true)
      await consolePage.context().close()
    }
  })
})
