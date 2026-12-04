import { addAdmin } from "../fixtures/admins.ts"
import { expect, test } from "../fixtures/test.ts"
import { consoleIn, enrolled } from "../utils/admin.ts"

test.describe("the admin console", () => {
  test("an invite enrolls the admin's own passkey, which signs them in again later", async ({ browser, request }) => {
    const admin = await addAdmin(request, "admin")
    const page = await consoleIn(browser)

    await page.goto(`/admin/enroll?code=${admin.code}`)
    await expect(page.getByRole("heading", { name: "Set up your admin passkey", level: 1 })).toBeVisible()
    await page.getByRole("button", { name: "Create passkey" }).click()
    await expect(page.getByRole("heading", { name: "Users", level: 1 })).toBeVisible()
    await expect(page.getByRole("complementary", { name: "Admin console" })).toContainText("Ada admin")

    await page.getByRole("button", { name: "Sign out" }).click()
    await expect(page.getByRole("heading", { name: "Sign in to the admin console", level: 1 })).toBeVisible()
    await page.getByRole("button", { name: "Sign in with passkey" }).click()

    await expect(page.getByRole("heading", { name: "Users", level: 1 })).toBeVisible()
    await page.context().close()
  })

  test("an invite works once", async ({ browser, request }) => {
    const admin = await addAdmin(request, "admin")
    const first = await enrolled(browser, admin)
    const second = await consoleIn(browser)

    await second.goto(`/admin/enroll?code=${admin.code}`)
    await second.getByRole("button", { name: "Create passkey" }).click()

    await expect(second.getByRole("status")).toHaveText(
      "This invite has been used or has expired. Ask for a new one: each works once, for 24 hours."
    )
    await expect(second.getByRole("heading", { name: "Users", level: 1 })).toBeHidden()
    await first.context().close()
    await second.context().close()
  })

  test("an admin finds a user and overrides their plan with a reason, which the user's plan follows", async ({ browser, page, request, user }) => {
    const admin = await addAdmin(request, "admin")
    const consolePage = await enrolled(browser, admin)

    await consolePage.getByRole("searchbox", { name: "Find a user" }).fill(user.id)
    const found = consolePage.getByRole("list", { name: "Users" }).getByRole("listitem")
    await expect(found).toHaveCount(1)
    await expect(found).toContainText(user.id)
    await found.getByRole("link").click()
    await expect(consolePage.getByRole("region", { name: "Their plan" }).getByRole("heading", { name: "Free" }))
      .toBeVisible()

    await consolePage.getByRole("tab", { name: "Overrides" }).click()
    const form = consolePage.getByRole("form", { name: "Set an override" })
    await expect(form.getByRole("combobox", { name: "Entitlement" })).toHaveText("Agents")
    await form.getByRole("textbox", { name: "Value, in agents" }).fill("5")
    await form.getByRole("textbox", { name: "Reason" }).fill("Asked for more agents in support #1")
    await form.getByRole("button", { name: "Set override" }).click()

    const overrides = consolePage.getByRole("region", { name: "Overrides" })
    await expect(overrides.getByRole("row").filter({ hasText: "Asked for more agents in support #1" })).toContainText(
      "Agents"
    )
    await page.goto("/settings/plan")
    await expect(page.getByRole("list", { name: "What it includes" })).toContainText("5 agents")
    await consolePage.context().close()
  })

  test("support can look at a user but not change their plan", async ({ browser, request, user }) => {
    const support = await addAdmin(request, "support")
    const consolePage = await enrolled(browser, support)

    await consolePage.getByRole("searchbox", { name: "Find a user" }).fill(user.id)
    const found = consolePage.getByRole("list", { name: "Users" }).getByRole("listitem")
    await expect(found).toHaveCount(1)
    await found.getByRole("link").click()

    await expect(consolePage.getByRole("region", { name: "Their usage" })).toBeVisible()
    await consolePage.getByRole("tab", { name: "Overrides" }).click()
    const form = consolePage.getByRole("form", { name: "Set an override" })
    await expect(form.getByRole("button", { name: "Set override" })).toBeDisabled()
    await expect(form.getByText("Support can look, not change")).toBeVisible()
    await expect(
      consolePage.getByRole("complementary", { name: "Admin console" }).getByRole("link", { name: "Switches" })
    )
      .toBeVisible()
    await consolePage.context().close()
  })
})
