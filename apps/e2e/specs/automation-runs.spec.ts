import { addAdmin } from "../fixtures/admins.ts"
import { expect, test } from "../fixtures/test.ts"
import { createAgent } from "../utils/agents.ts"
import { fireAutomation, saveAgentBuy } from "../utils/automations.ts"
import { createAgentWithBudget } from "../utils/intents.ts"

test.describe("an automation's runs", () => {
  test("a run whose trade fills says it traded", async ({ page, funded: _funded }) => {
    const agent = await createAgent(page, { stocks: ["NVDA NVIDIA"], askAbove: 100 })
    const automation = await saveAgentBuy(page, {
      agentId: agent.id,
      name: "Small buy",
      dollars: 20,
      symbols: ["NVDA"]
    })

    await fireAutomation(page, automation)
    await page.goto(`/automations/${automation}`)

    const run = page.getByRole("region", { name: "Runs" }).getByRole("listitem").filter({
      hasText: "It was run by hand."
    })
    await expect(run).toContainText("Traded")
    await expect(run.getByRole("list", { name: "Trades it proposed" })).toContainText("Buy $20.00 of NVIDIA")
  })

  test("a run whose trades were all blocked says so, and by which rule", async ({ page, funded: _funded }) => {
    // $350 of $1,000 would put over 30% in NVIDIA, past its max in one stock.
    await createAgentWithBudget(page, { dailyBudget: 500, askAbove: 400 })
    const agentId = new URL(page.url()).pathname.split("/").at(-1)!
    const automation = await saveAgentBuy(page, { agentId, name: "Too much", dollars: 350, symbols: ["NVDA"] })

    await fireAutomation(page, automation)
    await page.goto(`/automations/${automation}`)

    const run = page.getByRole("region", { name: "Runs" }).getByRole("listitem").filter({
      hasText: "It was run by hand."
    })
    await expect(run).toContainText("Blocked")
    await expect(run.getByText("Its trades were blocked by Max in one stock, so nothing was traded.")).toBeVisible()
  })

  test("a run past the plan's runs for the day is skipped, and says so with the way to your plan", async ({ page, request, funded }) => {
    const agent = await createAgent(page, { stocks: ["NVDA NVIDIA"], askAbove: 100 })
    const automation = await saveAgentBuy(page, {
      agentId: agent.id,
      name: "Over the limit",
      dollars: 20,
      symbols: ["NVDA"]
    })
    const admin = await addAdmin(request, "admin")
    await admin.setOverride(funded.id, "automations.runsPerDay", 0)

    await fireAutomation(page, automation)
    await page.goto(`/automations/${automation}`)

    const run = page.getByRole("region", { name: "Runs" }).getByRole("listitem").filter({
      hasText: "It was run by hand."
    })
    const notice = run.getByRole("status")
    await expect(run).toContainText("Skipped")
    await expect(notice).toContainText("No more automation runs today")
    await expect(notice).toContainText(/Resets at \d{2}:\d{2} your time/)
    await expect(notice.getByRole("link", { name: "See your plan" })).toBeVisible()
    await expect(run.getByRole("list", { name: "Trades it proposed" })).toBeHidden()
  })
})

test.describe("an agent's automations", () => {
  test("removing the agent deletes its automations", async ({ page, funded: _funded }) => {
    const agent = await createAgent(page, { name: "Going away" })
    await saveAgentBuy(page, { agentId: agent.id, name: "Its weekly buy", dollars: 20, symbols: ["NVDA"] })
    await page.goto("/automations")
    await expect(page.getByRole("link", { name: /^Its weekly buy / })).toBeVisible()

    await page.goto(`/agents/${agent.id}`)
    await page.getByRole("button", { name: "Remove", exact: true }).click()
    const confirm = page.getByRole("region", { name: "Remove Going away?" })
    await expect(confirm).toContainText("its automations are deleted with it")
    await confirm.getByRole("button", { name: "Remove agent" }).click()
    await expect(page).toHaveURL(/\/agents$/)

    await page.goto("/automations")
    await expect(page.getByRole("heading", { name: "No automations yet" })).toBeVisible()
  })
})
