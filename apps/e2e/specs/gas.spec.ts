import { expect, test } from "../fixtures/test.ts"
import { createAgent } from "../utils/agents.ts"
import { askToBuy, tradeCard } from "../utils/intents.ts"

test.describe("the gas setting", () => {
  test("a new person's gas is sponsored, then from their cash, with the month's budget", async ({ page, user: _user }) => {
    await page.goto("/settings")

    const gas = page.getByRole("region", { name: "Gas", exact: true })
    await expect(gas.getByRole("radio", { name: "Sponsored, then your cash" })).toBeChecked()
    await expect(gas.getByRole("meter", { name: "Sponsored gas this month" })).toBeVisible()
    await expect(gas).toMatchAriaSnapshot(`
      - text: Sponsored gas this month $0.00 of $2.00
      - meter "Sponsored gas this month"
      - text: $2.00 left this month
    `)
  })

  test("a choice is saved as soon as it's made", async ({ page, user: _user }) => {
    await page.goto("/settings")
    const gas = page.getByRole("region", { name: "Gas", exact: true })
    const saved = page.waitForResponse((response) =>
      response.url().endsWith("/api/gas") && response.request().method() !== "GET"
    )

    await gas.getByRole("radio", { name: "Always from your cash" }).click()

    expect((await saved).status(), "the gas setting saved").toBe(200)
    await page.reload()
    await expect(gas.getByRole("radio", { name: "Always from your cash" })).toBeChecked()
  })

  test("with gas from your cash, an agent's trade pays its gas from your cash", async ({ page, funded: _funded }) => {
    await page.goto("/settings")
    const saved = page.waitForResponse((response) =>
      response.url().endsWith("/api/gas") && response.request().method() !== "GET"
    )
    await page.getByRole("region", { name: "Gas", exact: true }).getByRole("radio", { name: "Always from your cash" })
      .click()
    expect((await saved).status(), "the gas setting saved").toBe(200)
    await createAgent(page)
    const gas = page.getByRole("region", { name: "Gas", exact: true })
    await expect(gas.getByRole("definition").nth(2)).toHaveText("Always from your cash")

    await askToBuy(page, 20)

    await expect(tradeCard(page).getByRole("heading", { name: "Bought $20.00 of NVIDIA" })).toBeVisible()
    await page.reload()
    await expect(gas.getByRole("definition").first()).toHaveText(/^(Under \$0\.01|\$\d+\.\d{2}), all from your cash$/)
  })
})
