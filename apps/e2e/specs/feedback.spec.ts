import { addAdmin } from "../fixtures/admins.ts"
import { expect, test } from "../fixtures/test.ts"
import { enrolled } from "../utils/admin.ts"
import { ask, lastTurn, unique } from "../utils/assistant.ts"

test.describe("feedback", () => {
  test("an idea from the sidebar reaches the admin console, where an admin resolves it", async ({ browser, page, request, user: _user }) => {
    const idea = unique("Let me sort agents by profit")
    await page.goto("/home")

    await page.getByRole("button", { name: "Feedback", exact: true }).click()
    const dialog = page.getByRole("dialog", { name: "Send feedback" })
    await dialog.getByRole("button", { name: "An idea" }).click()
    await dialog.getByRole("textbox", { name: "What's your idea?" }).fill(idea)
    await dialog.getByRole("button", { name: "Send" }).click()

    await expect(page.getByText("Thanks, bluechip's team will read it.")).toBeVisible()
    await expect(dialog).toBeHidden()

    const admin = await enrolled(browser, await addAdmin(request, "admin"))
    await admin.goto("/admin/feedback")
    const item = admin.getByRole("list", { name: "Feedback" }).getByRole("listitem").filter({ hasText: idea })
    await expect(item).toContainText("An idea")
    await expect(item).toContainText("/home")
    await item.getByRole("button", { name: "Resolve" }).click()
    await expect(item).toBeHidden()
    await admin.context().close()
  })

  test("a thumb down on an answer asks what went wrong, about that answer", async ({ page, replies, user: _user }) => {
    const to = unique("What's Nvidia at?")
    await ask(page, replies, { to, rounds: [[{ text: "Nvidia is at $1,000,000." }]] })

    await lastTurn(page).getByRole("button", { name: "Not a good answer" }).click()
    const dialog = page.getByRole("dialog", { name: "What went wrong?" })
    await dialog.getByRole("textbox", { name: "What was wrong with this answer?" }).fill("That price is made up.")
    await dialog.getByRole("button", { name: "Send" }).click()

    await expect(page.getByText("Thanks, bluechip's team will read it.")).toBeVisible()
  })

  test("a thumb up on an answer stays chosen", async ({ page, replies, user: _user }) => {
    const to = unique("Thanks!")
    await ask(page, replies, { to, rounds: [[{ text: "Any time." }]] })

    const up = lastTurn(page).getByRole("button", { name: "Good answer", exact: true })
    await up.click()

    await expect(up).toHaveAttribute("aria-pressed", "true")
  })

  test("a report without words isn't sent", async ({ page, user: _user }) => {
    await page.goto("/home")

    await page.getByRole("button", { name: "Feedback", exact: true }).click()
    const dialog = page.getByRole("dialog", { name: "Send feedback" })
    await dialog.getByRole("button", { name: "Send" }).click()

    await expect(dialog.getByText("Write a few words, so we know what to look at.")).toBeVisible()
  })
})
