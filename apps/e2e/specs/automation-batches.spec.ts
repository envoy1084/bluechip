import { expect, test } from "../fixtures/test.ts"
import { batchApproval, fireBatch } from "../utils/automations.ts"
import { agentActivity } from "../utils/intents.ts"

test.describe("an automation's plan of several trades", () => {
  test("waits as one approval listing every trade, and one Face ID fills them all", async ({ page, funded: _funded }) => {
    await fireBatch(page)
    await page.goto("/approvals")

    await expect(page.getByText("2 trades wait for your approval")).toBeVisible()
    await expect(batchApproval(page)).toHaveCount(1)
    await expect(batchApproval(page).getByText("Buy $100.00 of NVIDIA", { exact: true })).toBeVisible()
    await expect(batchApproval(page).getByText("Buy $100.00 of Apple", { exact: true })).toBeVisible()

    await batchApproval(page).getByRole("button", { name: "Approve 2 trades with Face ID" }).click()

    const approved = page.getByRole("region", { name: /^You approved: buy / })
    await expect(approved.getByRole("heading", { name: /^Bought / })).toBeVisible()
    await expect(page.getByLabel("2 waiting")).toBeHidden()
  })

  test("the agent's history lists each trade of the plan", async ({ page, funded: _funded }) => {
    const agent = await fireBatch(page)

    await page.goto(`/agents/${agent.id}/history`)

    const activity = agentActivity(page)
    await expect(activity.getByRole("listitem").filter({ hasText: /\$100\.00 of NVIDIA/ })).toBeVisible()
    await expect(activity.getByRole("listitem").filter({ hasText: /\$100\.00 of Apple/ })).toBeVisible()
  })
})
