import { expect, test } from "../fixtures/test.ts"
import { createAgent } from "../utils/agents.ts"
import { askToBuy, tradeCard } from "../utils/intents.ts"

test.describe("the gas setting", () => {
  test("a new person's gas is sponsored, then from their cash, chosen on their plan", async ({ page, user: _user }) => {
    await page.goto("/settings/plan")

    const gas = page.getByRole("region", { name: "Gas", exact: true })
    await expect(gas.getByRole("radio", { name: "Sponsored, then your cash" })).toBeChecked()
  })

  test("a choice is saved as soon as it's made", async ({ page, user: _user }) => {
    await page.goto("/settings/plan")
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
    await page.goto("/settings/plan")
    const saved = page.waitForResponse((response) =>
      response.url().endsWith("/api/gas") && response.request().method() !== "GET"
    )
    await page.getByRole("region", { name: "Gas", exact: true }).getByRole("radio", { name: "Always from your cash" })
      .click()
    expect((await saved).status(), "the gas setting saved").toBe(200)
    await createAgent(page)

    await askToBuy(page, 20)

    await expect(tradeCard(page).getByRole("heading", { name: "Bought $20.00 of NVIDIA" })).toBeVisible()
    await page.goto("/activity")
    await page.getByText("Bought $19.94 of NVIDIA").click()
    const details = page.getByRole("dialog", { name: "Bought $19.94 of NVIDIA" })
    await expect(details.getByRole("region", { name: "How it was routed" })).toContainText(
      /(Under \$0\.01|\$\d+\.\d{2}), paid from your cash/
    )
  })
})
