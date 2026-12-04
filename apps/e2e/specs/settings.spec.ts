import { addAdmin } from "../fixtures/admins.ts"
import { expect, test } from "../fixtures/test.ts"
import { createAgent } from "../utils/agents.ts"

test.describe("settings", () => {
  test("a saved name greets you on home", async ({ page, user: _user }) => {
    await page.goto("/settings")
    const name = page.getByRole("textbox", { name: "Display name" })
    await expect(page.getByRole("button", { name: "Save" })).toBeDisabled()

    await name.fill("  Ada ")
    await page.getByRole("button", { name: "Save" }).click()

    await expect(page.getByRole("button", { name: "Save" })).toBeDisabled()
    await page.getByRole("link", { name: "Home", exact: true }).click()
    await expect(page.getByRole("heading", { level: 2, name: /^Good (morning|afternoon|evening), Ada$/ })).toBeVisible()
  })

  test("a cleared name goes back to a plain greeting", async ({ page, user: _user }) => {
    await page.goto("/settings")
    const name = page.getByRole("textbox", { name: "Display name" })
    await name.fill("Grace")
    await page.getByRole("button", { name: "Save" }).click()
    await expect(page.getByRole("button", { name: "Save" })).toBeDisabled()

    await name.fill("")
    await page.getByRole("button", { name: "Save" }).click()

    await expect(page.getByRole("button", { name: "Save" })).toBeDisabled()
    await page.reload()
    await expect(page.getByRole("textbox", { name: "Display name" })).toHaveValue("")
    await page.getByRole("link", { name: "Home", exact: true }).click()
    await expect(page.getByRole("heading", { level: 2, name: /^Good (morning|afternoon|evening)$/ })).toBeVisible()
  })

  test("the time zone: this browser's on the first visit, then changed in settings", async ({ page, user: _user }) => {
    await page.goto("/settings")
    const zone = page.getByRole("combobox", { name: "Time zone" })
    const browserZone = await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone)
    await expect(zone).toHaveValue(browserZone === "UTC" ? "UTC" : browserZone.split("/").at(-1)!.replaceAll("_", " "))

    await zone.fill("Tokyo")
    const saved = page.waitForResponse((response) =>
      response.url().endsWith("/api/account/time-zone") &&
      response.request().postData()?.includes("Asia/Tokyo") === true
    )
    await page.getByRole("option", { name: /^Tokyo/ }).click()

    await expect(zone).toHaveValue("Tokyo")
    expect((await saved).status(), "the time zone saved").toBe(200)
    await page.reload()
    await expect(page.getByRole("combobox", { name: "Time zone" })).toHaveValue("Tokyo")
    await page.goto("/settings/notifications")
    await page.getByRole("switch", { name: "Quiet hours" }).click()
    await expect(page.getByText(/^In Tokyo time\./)).toBeVisible()
  })

  test("a plan with the standard model: Quick picked in settings, and the composer starts on it", async ({ page, request, user }) => {
    const admin = await addAdmin(request, "admin")
    await admin.setOverride(user.id, "assistant.model", "standard")
    await page.goto("/settings")
    const model = page.getByRole("combobox", { name: /^Assistant model/ })
    await expect(model).toHaveText("Standard")

    const saved = page.waitForResponse((response) => response.url().endsWith("/api/account/assistant-model"))
    await model.click()
    await page.getByRole("option", { name: "Quick" }).click()

    expect((await saved).status(), "the model saved").toBe(200)
    await page.reload()
    await expect(page.getByRole("combobox", { name: /^Assistant model/ })).toHaveText("Quick")
    await page.goto("/chat")
    await expect(page.getByRole("combobox", { name: "Assistant model: Quick" })).toBeVisible()
  })

  test("the free plan offers no model to pick", async ({ page, user: _user }) => {
    await page.goto("/settings")
    await expect(page.getByRole("combobox", { name: "Time zone" })).toBeVisible()

    await expect(page.getByRole("combobox", { name: /^Assistant model/ })).toHaveCount(0)
  })

  test("the account shows its address", async ({ page, user }) => {
    await page.goto("/settings")

    await expect(page.getByText("Your account on Base. People can send to your name or your address.")).toBeVisible()
    await expect(page.getByRole("main")).toContainText(`${user.address.slice(0, 6)}…${user.address.slice(-4)}`)
  })

  test("Settings stays highlighted in the sidebar on its pages", async ({ page, user: _user }) => {
    await page.goto("/settings/security")

    await expect(page.getByRole("complementary", { name: "App navigation" }).getByRole("link", { name: "Settings" }))
      .toHaveAttribute("data-active", "true")
  })

  test("Security settings opens your passkeys, recovery and devices", async ({ page, user: _user }) => {
    await page.goto("/settings")

    await page.getByRole("link", { name: "Security settings" }).click()

    await expect(page).toHaveURL(/\/settings\/security$/)
    await expect(page.getByRole("heading", { name: "Security", level: 1 })).toBeVisible()
    await expect(page.getByText("This device", { exact: true }).first()).toBeVisible()
  })

  test("Open the audit log opens it", async ({ page, user: _user }) => {
    await page.goto("/settings")

    await page.getByRole("link", { name: "Open the audit log" }).click()

    await expect(page).toHaveURL(/\/settings\/audit$/)
  })

  test("See memories opens an empty memory page for a new person", async ({ page, user: _user }) => {
    await page.goto("/settings")

    await page.getByRole("link", { name: "See memories" }).click()

    await expect(page).toHaveURL(/\/settings\/memories$/)
    await expect(page.getByRole("heading", { name: "Memory", level: 1 })).toBeVisible()
    await expect(page.getByText("Nothing remembered yet")).toBeVisible()
  })

  test("the danger zone stays hidden without agents", async ({ page, user: _user }) => {
    await page.goto("/settings")

    await expect(page.getByRole("heading", { name: "Memory" })).toBeVisible()
    await expect(page.getByRole("heading", { name: "Danger zone" })).toBeHidden()
    await expect(page.getByRole("button", { name: "Pause all" })).toBeHidden()
  })

  test("Remove all agents revokes every agent with one Face ID", async ({ page, funded: _funded }) => {
    await createAgent(page, { name: "First picker" })
    await createAgent(page, { name: "Second picker" })
    await page.goto("/settings")

    await page.getByRole("button", { name: "Remove all" }).click()
    await expect(page.getByRole("alertdialog")).toContainText("Remove all 2 agents?")
    await page.getByRole("button", { name: "Remove with Face ID" }).click()

    await expect(page.getByRole("heading", { name: "Every agent is removed" })).toBeVisible()
    await page.getByRole("button", { name: "Done" }).click()
    await expect(page.getByRole("heading", { name: "Danger zone" })).toBeHidden()
  })
})
