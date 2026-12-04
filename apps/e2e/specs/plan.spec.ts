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
      "A 0.30% bluechip fee on each trade",
      "2 agents",
      "5 active automations",
      "Automations as often as every hour",
      "Sponsored gas, or gas from your cash",
      "100 memories",
      "Telegram",
      "Chats kept for 90 days",
      "The assistant's quick model"
    ])
    await expect(plan).toContainText("You're on Free.")
    // Numbers morph, repeating their digits in the DOM: read as the accessibility tree reads them.
    await expect(page.getByRole("region", { name: "Your usage" })).toMatchAriaSnapshot(`
      - listitem:
        - text: Exports 0 of 2
        - meter "Exports"
    `)
  })

  test("an export counts against the month's exports", async ({ page, user: _user }) => {
    await page.goto("/settings/exports")
    await page.getByRole("button", { name: "Ask for it" }).click()
    await expect(page.getByRole("link", { name: "Download Trades, CSV" })).toBeVisible()

    await page.goto("/settings/plan")

    await expect(page.getByRole("region", { name: "Your usage" })).toMatchAriaSnapshot(`
      - listitem:
        - text: Exports 1 of 2
        - meter "Exports"
    `)
  })
})

test.describe("a limit reached", () => {
  test("the month's third export is refused, in words, with when it resets, the plan that allows more and the way to your plan", async ({ page, user: _user }) => {
    for (let count = 0; count < 2; count++) {
      const response = await page.request.post("/api/exports", {
        headers: apiHeaders,
        data: { requestId: randomUUID(), kind: "trades", format: "csv", taxYear: null }
      })
      expect(response.status(), "POST /api/exports").toBe(200)
    }
    await page.goto("/settings/exports")

    await page.getByRole("button", { name: "Ask for it" }).click()

    const notice = page.getByRole("status").filter({ hasText: "No more exports this month" })
    await expect(notice).toContainText("You've used your 2 exports this month.")
    await expect(notice).toContainText(/^.*Resets at .+ your time/)
    await expect(notice).toContainText("Plus allows 20 exports a month.")
    await notice.getByRole("link", { name: "See your plan" }).click()
    await expect(page.getByRole("region", { name: "Your usage" })).toMatchAriaSnapshot(`
      - listitem:
        - text: Exports 2 of 2
    `)
  })
})

test.describe("paying for a plan", () => {
  test("Plus with Face ID: its price and term before signing, then paid, and the plan follows", async ({ page, funded: _funded }) => {
    await page.goto("/settings/plan")
    await page.getByRole("region", { name: "Your plan" }).getByRole("button", { name: "Upgrade" }).click()
    const plans = page.getByRole("dialog", { name: "Change plan" }).getByRole("list", { name: "Plans" })
    await expect(plans.getByRole("listitem", { name: "Free" })).toContainText("Your plan")

    await plans.getByRole("listitem", { name: "Plus" }).getByRole("button", { name: "Get Plus" }).click()

    const dialog = page.getByRole("alertdialog")
    await expect(dialog.getByRole("heading", { name: "Pay for Plus" })).toBeVisible()
    await expect(dialog).toContainText("Plus for a month$9.00")
    await expect(dialog).toContainText("You pay now, in USDC$9.00")
    await expect(dialog).toContainText("StartsNow")
    await expect(dialog).toContainText(/Runs until\w{3} \d{1,2} \w{3}/)
    await expect(dialog).not.toContainText("unused part")

    await dialog.getByRole("button", { name: "Pay with Face ID" }).click()

    await expect(dialog.getByRole("heading", { name: "Plus is paid for" })).toBeVisible({ timeout: 30_000 })
    await dialog.getByRole("button", { name: "Done" }).click()
    await expect(page.getByRole("region", { name: "Your plan" }).getByRole("heading", { name: "Plus" })).toBeVisible()
    await page.getByRole("region", { name: "Your plan" }).getByRole("button", { name: "Change plan" }).click()
    await expect(plans.getByRole("listitem", { name: "Plus" })).toContainText("Your plan")
    await expect(plans.getByRole("button", { name: "Add a month of Plus" })).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(page.getByRole("region", { name: "Payments" })).toContainText(/Plus for a month.+\$9\.00Paid/)
  })

  test("too little cash says so, with the way to add some, and nothing is paid", async ({ page, user: _user }) => {
    await page.goto("/settings/plan?choose=true")

    await page.getByRole("dialog", { name: "Change plan" }).getByRole("button", { name: "Get Pro" }).click()

    // A warning, told as a status: nothing failed, there just isn't the cash for it.
    await expect(page.getByRole("status").filter({ hasText: "less than this costs" })).toContainText(
      "You have $0.00 in cash, less than this costs."
    )
    await expect(page.getByRole("button", { name: "Add cash" })).toBeVisible()
    await expect(page.getByRole("alertdialog")).toBeHidden()
    await page.keyboard.press("Escape")
    await expect(page.getByRole("region", { name: "Payments" })).toContainText("No payments yet.")
  })
})
