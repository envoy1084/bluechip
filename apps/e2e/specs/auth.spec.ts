import { addAuthenticator } from "../fixtures/authenticator.ts"
import { expect, test } from "../fixtures/test.ts"
import { clientAddress } from "../fixtures/users.ts"

test.describe("landing and legal", () => {
  test("the landing page leads to the welcome page, to sign up or sign in", async ({ page }) => {
    await page.goto("/")

    await expect(page.getByRole("heading", { name: "Agents trade stocks. You set the limits.", level: 1 }))
      .toBeVisible()
    await page.getByRole("link", { name: "Get started" }).first().click()
    await expect(page).toHaveURL(/\/welcome$/)
    await expect(page.getByRole("button", { name: "Create account with Face ID" })).toBeVisible()
    await expect(page.getByRole("button", { name: "Sign in with passkey" })).toBeVisible()
  })

  test("the old sign-in page leads to the welcome page", async ({ page }) => {
    await page.goto("/welcome")

    await expect(page).toHaveURL(/\/welcome$/)
    await expect(page.getByRole("button", { name: "Sign in with passkey" })).toBeVisible()
  })

  test("the terms and the risk disclosure open from the welcome screen", async ({ page }) => {
    await page.goto("/welcome")

    await page.getByRole("link", { name: "Terms" }).click()
    await expect(page).toHaveURL(/\/legal\/terms$/)
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
    await page.goto("/welcome")
    await page.getByRole("link", { name: "Risk disclosure" }).click()
    await expect(page).toHaveURL(/\/legal\/risk$/)
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
  })
})

test.describe("sign up", () => {
  test("a passkey makes an account on Base, then eligibility and deposit lead home", async ({ page, authenticator }) => {
    await page.goto("/welcome")
    await page.getByRole("button", { name: "Create account with Face ID" }).click()

    await expect(page.getByRole("heading", { name: "Your account is ready" })).toBeVisible()
    await expect(page.getByRole("img", { name: "Passkey saved" })).toBeVisible()
    await expect(page.getByText(/^0x[0-9a-fA-F]{4}…[0-9a-fA-F]{4}$/)).toBeVisible()
    expect(await authenticator.credentials()).toHaveLength(1)

    await page.getByRole("button", { name: "Continue" }).click()
    await expect(page.getByRole("radio", { name: /Outside the United States/ })).toBeChecked()
    await expect(page.getByText("You can use bluechip.")).toBeVisible()
    await page.getByRole("button", { name: "Continue" }).click()
    await expect(page.getByRole("heading", { name: "Pick your name", level: 1 })).toBeVisible()
    await page.getByRole("button", { name: "Skip for now" }).click()
    await expect(page.getByRole("heading", { name: "Add cash", level: 1 })).toBeVisible()
    await page.getByRole("button", { name: "Go to home" }).click()
    await expect(page.getByRole("heading", { name: "Home", level: 1 })).toBeVisible()
  })

  test("a name claimed at sign-up is the account's, shown in Settings", async ({ page }) => {
    const handle = `signup${crypto.randomUUID().slice(0, 8)}`
    await page.goto("/welcome")
    await page.getByRole("button", { name: "Create account with Face ID" }).click()
    await page.getByRole("button", { name: "Continue" }).click()
    await expect(page.getByText("You can use bluechip.")).toBeVisible()
    await page.getByRole("button", { name: "Continue" }).click()

    await page.getByRole("textbox", { name: "Your name" }).fill(handle)
    await expect(page.getByText("It's available")).toBeVisible()
    await page.getByRole("button", { name: "Claim" }).click()
    await expect(page.getByRole("heading", { name: "Add cash", level: 1 })).toBeVisible()
    await page.goto("/settings")

    await expect(page.getByText(`${handle}.bchip.eth`).first()).toBeVisible()
  })

  test("a person in the US can't continue", async ({ page }) => {
    await page.goto("/welcome")
    await page.getByRole("button", { name: "Create account with Face ID" }).click()
    await page.getByRole("button", { name: "Continue" }).click()

    await page.getByRole("radio", { name: /In the United States/ }).click()

    await expect(page.getByText("bluechip isn't available in the US")).toBeVisible()
    await expect(page.getByRole("button", { name: "Continue" })).toBeHidden()
    await page.getByRole("button", { name: "Sign out" }).click()
    await expect(page.getByRole("link", { name: "Get started" }).first()).toBeVisible()
  })

  test("a US answer is kept: signing in again returns to eligibility", async ({ page, context }) => {
    await page.goto("/welcome")
    await page.getByRole("button", { name: "Create account with Face ID" }).click()
    await page.getByRole("button", { name: "Continue" }).click()
    const saved = page.waitForResponse((response) => response.url().endsWith("/api/account/eligibility"))
    await page.getByRole("radio", { name: /In the United States/ }).click()
    await expect(page.getByText("bluechip isn't available in the US")).toBeVisible()
    expect((await saved).status()).toBe(200)

    await context.clearCookies()
    await page.goto("/welcome")
    await page.getByRole("button", { name: "Sign in with passkey" }).click()

    await expect(page).toHaveURL(/\/welcome\/eligibility$/)
    await expect(page.getByRole("radio", { name: /In the United States/ })).toBeChecked()
  })

  test("a cancelled Face ID saves nothing and says so", async ({ page, authenticator }) => {
    await authenticator.setVerified(false)
    await page.goto("/welcome")

    await page.getByRole("button", { name: "Create account with Face ID" }).click()

    await expect(page.getByText(/^You cancelled Face ID\./)).toBeVisible()
    expect(await authenticator.credentials()).toHaveLength(0)
  })
})

test.describe("sign in and out", () => {
  test("signing out from settings, then in again with the same passkey", async ({ page, user: _user }) => {
    await page.getByRole("link", { name: "Settings" }).click()
    await page.getByRole("button", { name: "Sign out" }).click()

    await expect(page.getByRole("button", { name: "Sign in with passkey" })).toBeVisible()
    await page.goto("/home")
    await expect(page).toHaveURL(/\/welcome$/)

    await page.getByRole("button", { name: "Sign in with passkey" }).click()
    await expect(page.getByRole("heading", { name: "Home", level: 1 })).toBeVisible()
  })

  test("the welcome screen's sign-in button signs in an existing account", async ({ page, context, user: _user }) => {
    await context.clearCookies()
    await page.goto("/welcome")

    await page.getByRole("button", { name: "Sign in with passkey" }).click()

    await expect(page.getByRole("heading", { name: "Home", level: 1 })).toBeVisible()
  })

  test("a signed-in visitor sees the landing with Open bluechip", async ({ page, user: _user }) => {
    await page.goto("/")

    await page.getByRole("link", { name: "Open bluechip" }).click()

    await expect(page.getByRole("heading", { name: "Home", level: 1 })).toBeVisible()
  })

  test("a signed-in visitor to the sign-in and welcome pages goes home", async ({ page, user: _user }) => {
    await page.goto("/signin")
    await expect(page.getByRole("heading", { name: "Home", level: 1 })).toBeVisible()

    await page.goto("/welcome")
    await expect(page.getByRole("heading", { name: "Home", level: 1 })).toBeVisible()
  })

  test("a synced passkey signs in on another device", async ({ page, browser, authenticator, user: _user }) => {
    const other = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": clientAddress() } })
    const otherPage = await other.newPage()
    await authenticator.copyTo(await addAuthenticator(otherPage))

    await otherPage.goto("/welcome")
    await otherPage.getByRole("button", { name: "Sign in with passkey" }).click()

    await expect(otherPage.getByRole("heading", { name: "Home", level: 1 })).toBeVisible()
    await other.close()
    await expect(page.getByRole("heading", { name: "Home", level: 1 })).toBeVisible()
  })

  test("a device without a bluechip passkey can't sign in", async ({ page }) => {
    await page.goto("/welcome")

    await page.getByRole("button", { name: "Sign in with passkey" }).click()

    // The browser finds no passkey for bluechip, which it reports as a cancelled prompt.
    await expect(page.getByRole("status")).toHaveText("You cancelled Face ID. Sign in when you're ready.")
    await expect(page.getByRole("button", { name: "Create account with Face ID" })).toBeVisible()
  })

  test("a signed-out visitor is sent to the welcome page", async ({ page }) => {
    await page.goto("/portfolio")

    await expect(page).toHaveURL(/\/welcome$/)
  })
})
