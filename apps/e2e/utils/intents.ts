// Asking an agent for a trade the way a person does: the agent page's "Trade with this agent" card.
import { expect, type Page } from "@playwright/test"
import { createAgent, openRule, startAgent } from "./agents.ts"

/** The agent page's "Trade with this agent" card. */
export const tradeCard = (page: Page) => page.getByRole("region", { name: "Trade with this agent" })

/** The agent's history, its trades among its runs and rule changes, on its History tab (`/agents/:id/history`). */
export const agentActivity = (page: Page) => page.getByRole("region", { name: "History" })

/** Types an amount to spend on the agent page's trade card; its rules' answer follows below it. */
export const typeBuy = async (page: Page, dollars: number) => {
  await tradeCard(page).getByRole("textbox", { name: /^Buy / }).fill(String(dollars))
}

/** Asks the agent (on its page) to buy `dollars` of its first stock; resolves once the server has the request. */
export const askToBuy = async (page: Page, dollars: number) => {
  await typeBuy(page, dollars)
  const created = page.waitForResponse((response) =>
    response.url().endsWith("/api/intents") && response.request().method() === "POST"
  )
  await tradeCard(page).getByRole("button", { name: /^Ask .+ to buy$/ }).click()
  expect((await created).status(), "POST /api/intents").toBe(200)
}

/**
 * Makes a Stock picker for NVIDIA with a daily budget other than the template's, so its most at once may go higher, and
 * Max in one stock turned on at its 30%; locks it with Face ID and resolves on its page.
 */
export const createAgentWithBudget = async (
  page: Page,
  rules: { readonly dailyBudget: number; readonly atOnce: number }
) => {
  await startAgent(page)
  await page.getByRole("button", { name: "NVDA NVIDIA" }).click()
  await page.getByRole("textbox", { name: "Most a day" }).fill(String(rules.dailyBudget))
  await openRule(page, "Most at once")
  await page.getByRole("textbox", { name: "Most at once" }).fill(String(rules.atOnce))
  await page.getByRole("switch", { name: "Max in one stock" }).click()

  await page.getByRole("button", { name: "Review" }).click()
  await page.getByRole("button", { name: "Lock these rules with Face ID" }).click()
  await expect(page.getByRole("heading", { name: / is live$/ })).toBeVisible()

  await page.getByRole("link", { name: /^Go to / }).click()
  await expect(page).toHaveURL(/\/agents\/agent_[0-9a-z]+$/)
}

/** The approval request of a $150 buy of NVIDIA through a Stock picker. */
export const approvalRequest = (page: Page) =>
  page.getByRole("region", { name: "Stock picker wants to buy $150.00 of NVIDIA" })

/** A $150 buy through an agent that asks above $100: it waits for your approval. */
export const askOverLargestTrade = async (page: Page) => {
  await createAgent(page, { stocks: ["NVDA NVIDIA"], atOnce: 100 })
  await askToBuy(page, 150)
  await expect(tradeCard(page).getByText("Needs your approval", { exact: true })).toBeVisible()
}
