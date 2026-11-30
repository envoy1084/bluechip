import { addAuthenticator } from "../fixtures/authenticator.ts"
import { expect, test } from "../fixtures/test.ts"
import { clientAddress } from "../fixtures/users.ts"
import { createAgent } from "../utils/agents.ts"

test.describe("security: passkeys", () => {
  test("the passkey you signed up with is the one owner, and can't be removed", async ({ page, user: _user }) => {
    await page.goto("/settings/security")

    const passkeys = page.locator("section", { hasText: "Each passkey signs in and approves" })
    await expect(passkeys.getByText("This device", { exact: true })).toBeVisible()
    await expect(passkeys.getByText(/^On one device only, added /)).toBeVisible()
    await expect(passkeys.getByRole("button", { name: "Remove" })).toBeHidden()
    await expect(passkeys.getByText("You have one passkey. Add another so losing this device never locks you out."))
      .toBeVisible()
  })

  test("a hardware key added with Face ID becomes a second owner, then the first can be removed", async ({ page, funded: _funded }) => {
    const hardwareKey = await addAuthenticator(page, { transport: "usb" })
    await page.goto("/settings/security")

    await page.getByRole("button", { name: "Add a passkey" }).click()
    await page.getByRole("button", { name: "Add with Face ID" }).click()

    await expect(page.getByRole("heading", { name: "The passkey is added" })).toBeVisible()
    expect(await hardwareKey.credentials()).toHaveLength(1)
    await page.getByRole("button", { name: "Done" }).click()
    await expect(page.getByRole("button", { name: /^Remove / })).toHaveCount(2)
  })

  test("two passkeys from the same kind of device get names of their own", async ({ page, funded: _funded }) => {
    await addAuthenticator(page, { transport: "usb" })
    await page.goto("/settings/security")

    await page.getByRole("button", { name: "Add a passkey" }).click()
    await page.getByRole("button", { name: "Add with Face ID" }).click()
    await expect(page.getByRole("heading", { name: "The passkey is added" })).toBeVisible()
    await page.getByRole("button", { name: "Done" }).click()

    const removes = page.getByRole("button", { name: /^Remove / })
    await expect(removes.first()).toHaveAccessibleName(/^Remove Passkey from [\w ]+$/)
    await expect(removes.last()).toHaveAccessibleName(/^Remove Passkey from [\w ]+ \(2\)$/)
  })

  test("removing a passkey asks first and ends with an outcome", async ({ page, funded: _funded }) => {
    await addAuthenticator(page, { transport: "usb" })
    await page.goto("/settings/security")
    await page.getByRole("button", { name: "Add a passkey" }).click()
    await page.getByRole("button", { name: "Add with Face ID" }).click()
    await expect(page.getByRole("heading", { name: "The passkey is added" })).toBeVisible()
    await page.getByRole("button", { name: "Done" }).click()

    await page.getByRole("button", { name: "Remove" }).last().click()
    await expect(page.getByRole("alertdialog")).toContainText("It can no longer sign in or approve anything")
    await page.getByRole("button", { name: "Remove with Face ID" }).click()

    await expect(page.getByRole("heading", { name: "The passkey is removed" })).toBeVisible()
  })

  test("a cancelled Face ID adds nothing and says so", async ({ page, authenticator, funded: _funded }) => {
    await addAuthenticator(page, { transport: "usb" })
    await page.goto("/settings/security")
    await authenticator.setVerified(false)

    await page.getByRole("button", { name: "Add a passkey" }).click()
    await page.getByRole("button", { name: "Add with Face ID" }).click()

    await expect(page.getByRole("alertdialog")).toContainText("Nothing changed")
    await authenticator.setVerified(true)
  })
})

test.describe("security: devices", () => {
  test("this browser is listed as this device, with no one to sign out", async ({ page, user: _user }) => {
    await page.goto("/settings/security")

    const devices = page.locator("section", { hasText: "Every browser signed in to your account." })
    await expect(devices.getByText("This device", { exact: true })).toBeVisible()
    await expect(devices.getByRole("button", { name: "Sign out" })).toBeHidden()
    await expect(devices.getByRole("button", { name: "Sign out others" })).toBeHidden()
  })

  test("another browser signed in is listed, notified, and signed out from here", async ({ browser, page, authenticator, user: _user }) => {
    const other = await browser.newPage({ extraHTTPHeaders: { "x-forwarded-for": clientAddress() } })
    await authenticator.copyTo(await addAuthenticator(other))
    await other.goto("/welcome")
    await other.getByRole("button", { name: "Sign in with passkey" }).click()
    await expect(other.getByRole("heading", { name: "Home", level: 1 })).toBeVisible()

    await page.goto("/settings/security")
    const devices = page.locator("section", { hasText: "Every browser signed in to your account." })
    await expect(devices.getByRole("button", { name: /^Sign out (?!others)/ })).toHaveCount(1)
    await devices.getByRole("button", { name: "Sign out others" }).click()

    await expect(devices.getByRole("button", { name: /^Sign out (?!others)/ })).toHaveCount(0)
    await other.reload()
    await expect(other).toHaveURL(/\/welcome$/)
    await other.close()
  })

  test("a browser signed out from another one says so, and offers to sign in again", async ({ browser, page, authenticator, user: _user }) => {
    const other = await browser.newPage({ extraHTTPHeaders: { "x-forwarded-for": clientAddress() } })
    await authenticator.copyTo(await addAuthenticator(other))
    await other.goto("/welcome")
    await other.getByRole("button", { name: "Sign in with passkey" }).click()
    await expect(other.getByRole("heading", { name: "Home", level: 1 })).toBeVisible()

    await page.goto("/settings/security")
    await page.locator("section", { hasText: "Every browser signed in to your account." })
      .getByRole("button", { name: "Sign out others" }).click()

    // The open page learns it from its live events, without a reload.
    await expect(other.getByRole("heading", { name: "You were signed out" })).toBeVisible()
    await other.getByRole("link", { name: "Sign in again" }).click()
    await expect(other).toHaveURL(/\/welcome$/)
    await other.close()
  })
})

test.describe("security log", () => {
  test("a new account's log is this browser signing in, by you on the web", async ({ page, user: _user }) => {
    await page.goto("/settings/security")

    const log = page.getByRole("list", { name: "Security log" }).getByRole("listitem")
    await expect(log).toHaveCount(1)
    await expect(log).toHaveText(/^You signed in on Chrome on \w+\s*You on the web, Chrome, Today at \d{2}:\d{2}$/)
  })

  test("an agent locked with Face ID is logged above the sign-in", async ({ page, funded: _funded }) => {
    await createAgent(page, { name: "Logged picker" })

    await page.goto("/settings/security")

    const log = page.getByRole("list", { name: "Security log" }).getByRole("listitem")
    await expect(log.first()).toContainText("You locked Logged picker's rules with Face ID")
    await expect(log.last()).toContainText("You signed in on Chrome")
  })
})
