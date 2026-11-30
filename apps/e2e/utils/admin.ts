// The admin console, in a browser of its own: an admin's passkey is theirs, never a user's.
import type { Browser, Page } from "@playwright/test"
import type { Admin } from "../fixtures/admins.ts"
import { addAuthenticator } from "../fixtures/authenticator.ts"
import { clientAddress } from "../fixtures/users.ts"

/** A new browser with a passkey authenticator of its own, on a network of its own. */
export const consoleIn = async (browser: Browser): Promise<Page> => {
  const context = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": clientAddress() } })
  const page = await context.newPage()
  await addAuthenticator(page)
  return page
}

/** Enrolls `admin`'s passkey from its invite in a new browser, which it leaves signed in on the users page. */
export const enrolled = async (browser: Browser, admin: Admin): Promise<Page> => {
  const page = await consoleIn(browser)
  await page.goto(`/admin/enroll?code=${admin.code}`)
  await page.getByRole("button", { name: "Create passkey" }).click()
  await page.getByRole("heading", { name: "Users", level: 1 }).waitFor()
  return page
}
