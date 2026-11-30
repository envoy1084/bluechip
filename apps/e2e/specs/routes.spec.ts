import { randomUUID } from "node:crypto"
import { expect, test } from "../fixtures/test.ts"
import { apiHeaders } from "../fixtures/users.ts"
import { createAgent } from "../utils/agents.ts"
import { agentActivity, askToBuy, tradeCard } from "../utils/intents.ts"
import { giveCash, giveShares } from "../utils/trading.ts"

test.describe("your trade's route", () => {
  test("a small buy goes straight through the exchange's pool, and its preview says why and who pays gas", async ({ page, funded: _funded }) => {
    await page.goto("/stocks/NVDA")
    const form = page.getByRole("form", { name: "Trade NVIDIA" })
    await expect(form.getByText("$1,000.00 cash available")).toBeVisible()

    await form.getByRole("textbox", { name: "Buy NVIDIA" }).fill("20")

    await expect(form).toMatchAriaSnapshot(`
      - term: Route
      - definition: Straight through the exchange's pool
      - term: Gas
      - definition: /^(Under \\$0\\.01|About \\$\\d+\\.\\d{2}), paid by bluechip$/
      - paragraph: /^(It brought the most after gas\\.|The exchange's own pool was within 0\\.01% of the best, and it's the simplest to send\\.)$/
    `)
    await form.getByRole("button", { name: "Buy with Face ID" }).click()
    await expect(
      page.getByRole("region", { name: "Trade status" }).getByRole("heading", { name: "Bought $20.00 of NVIDIA" })
    )
      .toBeVisible()
  })

  test("a large buy of Strategy splits between its pool and the path through cbBTC, and fills", async ({ page, user }) => {
    await giveCash(user, 2500)
    await user.fund(page)
    await page.goto("/stocks/MSTR")
    const form = page.getByRole("form", { name: "Trade Strategy" })
    await expect(form.getByText("$3,500.00 cash available")).toBeVisible()

    await form.getByRole("textbox", { name: "Buy Strategy" }).fill("2000")

    await expect(form).toMatchAriaSnapshot(`
      - term: Route
      - definition: Split across 2 venues
    `)
    await form.getByRole("button", { name: "Buy with Face ID" }).click()
    await expect(
      page.getByRole("region", { name: "Trade status" }).getByRole("heading", { name: "Bought $2,000.00 of Strategy" })
    )
      .toBeVisible()
  })
})

test.describe("an agent's route", () => {
  test("an agent that may only trade through paths buys NVIDIA through WETH", async ({ page, funded: _funded }) => {
    const agent = await createAgent(page, { venues: ["Aerodrome path"] })

    await askToBuy(page, 20)

    await expect(tradeCard(page).getByRole("heading", { name: "Bought $20.00 of NVIDIA" })).toBeVisible()
    await page.goto(`/agents/${agent.id}/history`)
    const trade = agentActivity(page).getByRole("listitem").filter({ hasText: "Buy $20.00 of NVIDIA" })
    await expect(trade).toContainText("Filled")
    await expect(trade).toContainText("Through WETH")
  })

  test("a switch from NVIDIA to Alphabet goes in one trade, through cash", async ({ page, user }) => {
    await giveShares(user, { NVDA: 1 })
    await user.fund(page)
    const agent = await createAgent(page, { stocks: ["NVDA NVIDIA", "GOOGL Alphabet"] })

    const response = await page.request.post("/api/intents", {
      headers: apiHeaders,
      data: {
        requestId: randomUUID(),
        agentId: agent.id,
        leg: { symbol: "NVDA", side: "switch", to: "GOOGL", amount: { shares: "10000000" } }
      }
    })
    expect(response.status(), "POST /api/intents").toBe(200)

    await page.goto(`/agents/${agent.id}/history`)
    const trade = agentActivity(page).getByRole("listitem").filter({
      hasText: "Switch 0.1 shares of NVIDIA to Alphabet"
    })
    await expect(trade).toContainText("Filled")
    await page.goto("/portfolio")
    const holdings = page.getByRole("region", { name: "Holdings" })
    await expect(holdings.getByRole("link", { name: /^NVDA NVIDIA 0\.9 shares,/ })).toBeVisible()
    await expect(holdings.getByRole("link", { name: /^GOOGL Alphabet 0\.\d+ shares,/ })).toBeVisible()
  })
})
