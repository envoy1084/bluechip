import { randomUUID } from "node:crypto"
import { expect, test } from "../fixtures/test.ts"
import { apiHeaders } from "../fixtures/users.ts"

test.describe("your plan", () => {
  test("settings leads to the plan page: what the free plan includes, and nothing used yet", async ({ page, user: _user }) => {
    await page.goto("/settings")
    await page.getByRole("link", { name: "See your plan" }).click()

    await expect(page.getByRole("heading", { name: "Your plan", level: 1 })).toBeVisible()
    const plan = page.getByRole("region", { name: "Your plan" })
    await expect(plan.getByRole("heading", { name: "Free" })).toBeVisible()
    await expect(plan.getByRole("list", { name: "What it includes" }).getByRole("listitem")).toHaveText([
      "3 agents",
      "10 active automations",
      "Automations as often as every 15 minutes",
      "Sponsored gas, or gas from your cash",
      "500 memories",
      "Telegram",
      "Chats kept for 90 days"
    ])
    // Numbers morph, repeating their digits in the DOM: read as the accessibility tree reads them.
    await expect(page.getByRole("region", { name: "Your usage" })).toMatchAriaSnapshot(`
      - listitem:
        - text: Exports 0 of 5
        - meter "Exports"
        - text: 5 left this month
    `)
  })

  test("an export counts against the month's exports", async ({ page, user: _user }) => {
    await page.goto("/settings/exports")
    await page.getByRole("button", { name: "Ask for it" }).click()
    await expect(page.getByRole("link", { name: "Download Trades, CSV" })).toBeVisible()

    await page.goto("/settings/plan")

    await expect(page.getByRole("region", { name: "Your usage" })).toMatchAriaSnapshot(`
      - listitem:
        - text: Exports 1 of 5
        - meter "Exports"
        - text: 4 left this month
    `)
  })
})

test.describe("a limit reached", () => {
  test("the month's sixth export is refused, in words, with when it resets and the way to your plan", async ({ page, user: _user }) => {
    for (let count = 0; count < 5; count++) {
      const response = await page.request.post("/api/exports", {
        headers: apiHeaders,
        data: { requestId: randomUUID(), kind: "trades", format: "csv", taxYear: null }
      })
      expect(response.status(), "POST /api/exports").toBe(200)
    }
    await page.goto("/settings/exports")

    await page.getByRole("button", { name: "Ask for it" }).click()

    const notice = page.getByRole("status").filter({ hasText: "No more exports this month" })
    await expect(notice).toContainText("You've used your 5 exports this month.")
    await expect(notice).toContainText(/^.*Resets at .+ your time/)
    await notice.getByRole("link", { name: "See your plan" }).click()
    await expect(page.getByRole("region", { name: "Your usage" })).toMatchAriaSnapshot(`
      - listitem:
        - text: Exports 5 of 5
    `)
  })
})
