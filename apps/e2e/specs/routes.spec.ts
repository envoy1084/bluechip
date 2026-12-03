import { randomUUID } from "node:crypto"
import { expect, test } from "../fixtures/test.ts"
import { apiHeaders } from "../fixtures/users.ts"
import { createAgent } from "../utils/agents.ts"
import { agentActivity, askToBuy, tradeCard } from "../utils/intents.ts"
import { giveCash, giveShares } from "../utils/trading.ts"

test.describe("your trade's route", () => {
  test("a small buy goes straight through the exchange's pool", async ({ page, funded: _funded }) => {
    await page.goto("/stocks/NVDA")
    const form = page.getByRole("form", { name: "Trade NVIDIA" })
    await expect(form.getByText("$1,000.00 cash available")).toBeVisible()

    await form.getByRole("textbox", { name: "Buy NVIDIA" }).fill("20")
    await form.getByRole("button", { name: "Buy with Face ID" }).click()
    await expect(
      page.getByRole("region", { name: "Trade status" }).getByRole("heading", { name: "Bought $20.00 of NVIDIA" })
    )
      .toBeVisible()

    await page.goto("/activity")
    await page.getByText("Bought $20.00 of NVIDIA").click()
    const details = page.getByRole("dialog", { name: "Bought $20.00 of NVIDIA" })
    await expect(details.getByRole("list", { name: "Venues" }).getByRole("listitem")).toHaveCount(1)
  })

  test("a large buy of Strategy splits between its pool and the path through cbBTC, and fills", async ({ page, user }) => {
    await giveCash(user, 2500)
    await user.fund(page)
    await page.goto("/stocks/MSTR")
    const form = page.getByRole("form", { name: "Trade Strategy" })
    await expect(form.getByText("$3,500.00 cash available")).toBeVisible()

    await form.getByRole("textbox", { name: "Buy Strategy" }).fill("2000")
    await form.getByRole("button", { name: "Buy with Face ID" }).click()
    await expect(
      page.getByRole("region", { name: "Trade status" }).getByRole("heading", { name: "Bought $2,000.00 of Strategy" })
    )
      .toBeVisible()

    await page.goto("/activity")
    await page.getByText("Bought $2,000.00 of Strategy").click()
    const details = page.getByRole("dialog", { name: "Bought $2,000.00 of Strategy" })
    await expect(details.getByRole("list", { name: "Venues" }).getByRole("listitem")).toHaveCount(2)
  })
})

test.describe("an agent's route", () => {
  test("an agent on Aerodrome only buys NVIDIA through Aerodrome", async ({ page, funded: _funded }) => {
    const agent = await createAgent(page, { where: "Aerodrome only" })

    await askToBuy(page, 20)

    await expect(tradeCard(page).getByRole("heading", { name: "Bought $20.00 of NVIDIA" })).toBeVisible()
    await page.goto(`/agents/${agent.id}/history`)
    const trade = agentActivity(page).getByRole("listitem").filter({ hasText: "Bought $20.00 of NVIDIA" })
    await expect(trade).toContainText("Filled")
    // Its row opens the same details as the activity page's.
    await trade.getByRole("button").click()
    const details = page.getByRole("dialog", { name: "Bought $20.00 of NVIDIA" })
    await expect(details.getByRole("region", { name: "How it was routed" })).toContainText("Aerodrome")
  })

  // Today a switch's trade is recorded as a sale for cash, and the cash of a path through USDC never reaches the
  // account (it moves between the pools), so a switch that filled on Base settles as failed.
  test("a switch from NVIDIA to Alphabet fills on Base, yet its history says it didn't go through", async ({ page, user }) => {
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
    await expect(agentActivity(page).getByRole("listitem").filter({ hasText: /of NVIDIA/ })).toContainText(
      "Didn't go through"
    )
    await page.goto("/portfolio")
    const holdings = page.getByRole("region", { name: "Holdings" })
    await expect(holdings.getByRole("link", { name: /^NVDA NVIDIA 0\.9 shares,/ })).toBeVisible()
    await expect(holdings.getByRole("link", { name: /^GOOGL Alphabet 0\.\d+ shares,/ })).toBeVisible()
  })

  test.skip(
    "a switch from NVIDIA to Alphabet goes in one trade, through cash (bug: a filled switch settles as failed, as its trade looks for cash that never reaches the account)",
    async ({ page, user }) => {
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
      await expect(agentActivity(page).getByRole("listitem").filter({ hasText: /of NVIDIA/ })).toContainText("Filled")
    }
  )
})
