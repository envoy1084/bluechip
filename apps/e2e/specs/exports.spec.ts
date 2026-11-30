import { expect, test } from "../fixtures/test.ts"

test.describe("exports", () => {
  test("a new person has none yet, and settings leads here", async ({ page, user: _user }) => {
    await page.goto("/settings")
    await page.getByRole("region", { name: "Exports" }).getByRole("link", { name: "Exports" }).click()

    await expect(page.getByRole("heading", { name: "Exports", level: 1 })).toBeVisible()
    await expect(page.getByRole("heading", { name: "No exports yet" })).toBeVisible()
    await expect(page.getByText("Ask for one above. It shows here with its download link.")).toBeVisible()
  })

  test("the audit log as JSON is built, listed with its link, and holds the account being opened", async ({ page, user: _user }) => {
    await page.goto("/settings/exports")
    const form = page.getByRole("form", { name: "Ask for an export" })
    await form.getByRole("combobox", { name: "What" }).click()
    await page.getByRole("option", { name: "Audit log" }).click()
    await form.getByRole("combobox", { name: "Format" }).click()
    await page.getByRole("option", { name: "JSON" }).click()

    await form.getByRole("button", { name: "Ask for it" }).click()

    const exports = page.getByRole("region", { name: "Your exports" })
    await expect(exports).toContainText(
      /Audit log, JSON\s*Asked for today at \d{2}:\d{2}, ready until \w{3} \d{1,2} \w{3}/
    )
    const href = await exports.getByRole("link", { name: "Download Audit log, JSON" }).getAttribute("href")
    const file = await page.request.get(href!)
    expect(file.status(), "the export's file").toBe(200)
    expect(await file.text()).toContain("\"account.create\"")
  })

  test("a tax year is asked for only with realised profit", async ({ page, user: _user }) => {
    await page.goto("/settings/exports")
    const form = page.getByRole("form", { name: "Ask for an export" })
    await expect(form.getByRole("combobox", { name: "Tax year" })).toBeDisabled()

    await form.getByRole("combobox", { name: "What" }).click()
    await page.getByRole("option", { name: "Realised profit and loss" }).click()

    await expect(form.getByRole("combobox", { name: "Tax year" })).toBeEnabled()
  })
})
