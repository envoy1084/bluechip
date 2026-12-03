import { addAuthenticator } from "../fixtures/authenticator.ts"
import { expect, test } from "../fixtures/test.ts"
import { clientAddress } from "../fixtures/users.ts"

test.describe("security: passkeys", () => {
  test("the passkey you signed up with is the one owner, and can't be removed", async ({ page, user: _user }) => {
    await page.goto("/settings/security")

    const passkeys = page.getByRole("region", { name: "Passkeys" })
    await expect(passkeys.getByText("This device", { exact: true })).toBeVisible()
    await expect(passkeys.getByText(/^On one device only, added /)).toBeVisible()
    await expect(passkeys.getByRole("button", { name: "Remove" })).toBeHidden()
    await expect(passkeys.getByRole("button", { name: "Add a passkey" })).toBeVisible()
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

  test("a cancelled Face ID adds nothing, and says the passkey it made signs for nothing", async ({ page, authenticator, funded: _funded }) => {
    await addAuthenticator(page, { transport: "usb" })
    await page.goto("/settings/security")
    await authenticator.setVerified(false)

    await page.getByRole("button", { name: "Add a passkey" }).click()
    await page.getByRole("button", { name: "Add with Face ID" }).click()

    const dialog = page.getByRole("alertdialog")
    await expect(dialog).toContainText("You cancelled Face ID. Nothing changed.")
    // The hardware key made the passkey before Face ID was cancelled on the owner change.
    await expect(dialog).toContainText(/The new passkey (signs for nothing|is still on your device)/)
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

    await expect(page.getByText("Every other device is signed out")).toBeVisible()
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
