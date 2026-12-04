import { expect, test } from "../fixtures/test.ts"

test.describe("the pricing page", () => {
  test("the landing's nav leads to it: three plans, each with its fee per trade and its price", async ({ page }) => {
    await page.goto("/")
    await page.getByRole("navigation", { name: "Sections" }).getByRole("link", { name: "Pricing" }).click()

    await expect(page).toHaveURL(/\/pricing$/)
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Lower fees as you trade more")
    await expect(page.getByRole("article", { name: "Free" })).toContainText("0.30% per trade")
    await expect(page.getByRole("article", { name: "Plus" })).toContainText("0.15% per trade")
    await expect(page.getByRole("article", { name: "Pro" })).toContainText("0.05% per trade")
    await expect(page.getByRole("article", { name: "Plus" })).toContainText("a month")
    await expect(page.getByRole("article", { name: "Plus" }).getByText("$9", { exact: true })).toBeAttached()
  })

  test("yearly: a year costs ten months", async ({ page }) => {
    await page.goto("/pricing")

    await page.getByRole("tab", { name: "Yearly, two months free" }).click()

    const plus = page.getByRole("article", { name: "Plus" })
    await expect(plus.getByText("$90", { exact: true })).toBeAttached()
    await expect(plus).toContainText("$7.50 a month, paid for the year")
  })

  test("the calculator marks the plan that costs least for what you trade", async ({ page }) => {
    await page.goto("/pricing")
    const costs = page.getByRole("list", { name: "What each plan would cost you" })

    // $10,000 a month: Free's fees are $30, Plus's $15 and $9 for the plan.
    await expect(costs.getByRole("listitem").filter({ hasText: "Costs least" })).toContainText("Plus")
    await expect(costs.getByRole("listitem").filter({ hasText: "Free" })).toContainText("$30.00 in fees")

    await page.getByRole("slider", { name: "What you trade in a month" }).press("Home")

    await expect(costs.getByRole("listitem").filter({ hasText: "Costs least" })).toContainText("Free")
  })

  test("everything each plan includes, from bluechip's fee down", async ({ page }) => {
    await page.goto("/pricing")
    const table = page.getByRole("table", { name: "What each plan includes" })

    await expect(table.getByRole("row").nth(1)).toHaveText(/bluechip fee\s*0\.30%\s*0\.15%\s*0\.05%/)
    await expect(table.getByRole("row", { name: /^Agents/ })).toHaveText(/Agents\s*2\s*5\s*20/)
  })

  test("Choose Plus leads to your plan page, where it's bought", async ({ page }) => {
    await page.goto("/pricing")

    await expect(page.getByRole("link", { name: "Choose Plus" })).toHaveAttribute(
      "href",
      /\/settings\/plan\?choose=true$/
    )
    await expect(page.getByRole("link", { name: "Get started" }).first()).toHaveAttribute("href", /\/welcome$/)
  })

  test("its questions say plans never renew by themselves", async ({ page }) => {
    await page.goto("/pricing")

    await page.getByRole("button", { name: "Does a plan renew by itself?" }).click()

    await expect(page.getByText("No. A plan runs for the month or year you paid for, then ends.")).toBeVisible()
  })
})
