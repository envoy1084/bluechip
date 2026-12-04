// Money moved the way a person moves it: a buy on the stock's page and a withdrawal from Portfolio, each signed with the
// page's passkey. Holdings a screen needs without a trade come from the devnet's controls, for the test's own account.
import { localDeployment } from "@bluechip/chain/deployments/Base"
import { Anvil } from "@bluechip/devnet/Anvil"
import { fund } from "@bluechip/devnet/Tokens"
import { expect, type Page } from "@playwright/test"
import * as Effect from "effect/Effect"
import type { User } from "../fixtures/users.ts"
import { urls } from "../stack/Stack.ts"

const stock = (symbol: string) => {
  const found = localDeployment.stocks.find((candidate) => candidate.symbol === symbol)
  if (found === undefined) throw new Error(`e2e: bluechip doesn't trade ${symbol}`)
  return found
}

/** A stock's name as bluechip shows it: "NVIDIA" for NVDA. */
export const stockName = (symbol: string) => stock(symbol).name

/** Buys `dollars` of `symbol` on its page with Face ID; resolves once the trade is filled. */
export const buy = async (page: Page, symbol: string, dollars: number) => {
  const name = stockName(symbol)
  await page.goto(`/stocks/${symbol}`)
  // An amount typed before your cash has loaded is checked against none.
  await expect(page.getByText(/^\$[\d,]+\.\d{2} cash available$/)).not.toHaveText("$0.00 cash available")
  await page.getByRole("textbox", { name: `Buy ${name}` }).fill(String(dollars))
  // The quote is in: its "You get about" row says how many shares (the next, "At least", too).
  await expect(page.getByRole("definition").filter({ hasText: /^[\d.]+ shares$/ }).first()).toBeVisible()

  await page.getByRole("button", { name: "Buy with Face ID" }).click()
  await expect(page.getByRole("region", { name: "Trade status" }).getByRole("heading", { name: /^Bought \$/ }))
    .toBeVisible()
}

/**
 * Gives `user` whole shares of stocks (`{ TSLA: 3 }`), minted on the devnet. Call it before `user.fund(page)`: the
 * server keeps an account's balances for 15 seconds, and funding is what makes it read them again.
 */
export const giveShares = async (user: User, shares: Readonly<Record<string, number>>) => {
  const anvil = Anvil.make(urls.anvil)
  for (const [symbol, count] of Object.entries(shares)) {
    await Effect.runPromise(
      fund(anvil, localDeployment, user.address, stock(symbol).symbol as never, BigInt(count) * BigInt(100_000_000))
    )
  }
}

/**
 * Gives `user` more cash (`dollars` of USDC), minted on the devnet. Call it before `user.fund(page)`, as `giveShares`.
 */
export const giveCash = async (user: User, dollars: number) => {
  const anvil = Anvil.make(urls.anvil)
  await Effect.runPromise(fund(anvil, localDeployment, user.address, "USDC", BigInt(dollars) * BigInt(1_000_000)))
}

/** Withdraws `dollars` of cash to `to` from Portfolio's Withdraw dialog with Face ID; resolves once Base confirms it. */
export const withdraw = async (page: Page, dollars: number, to: string) => {
  await page.goto("/portfolio")
  await page.getByRole("region", { name: "Holdings" }).waitFor()
  await page.getByRole("button", { name: "Withdraw" }).first().click()

  const dialog = page.getByRole("dialog", { name: "Withdraw cash" })
  await dialog.getByRole("textbox", { name: "Amount" }).fill(String(dollars))
  await dialog.getByRole("textbox", { name: /^To an address or a name on Base/ }).fill(to)
  await dialog.getByRole("button", { name: "Review withdrawal" }).click()
  await dialog.getByRole("button", { name: "Withdraw with Face ID" }).click()
  // "Done" replaces "Close" once Base confirms it.
  await dialog.getByRole("button", { name: "Done", exact: true }).click()
}

/** The stocks page's list. */
export const stockList = (page: Page) => page.getByRole("region", { name: "Stocks on bluechip" })

/** Portfolio's holdings: each stock is a link to its page; cash is a button that opens Add cash. */
export const holdingRows = (page: Page) =>
  page.getByRole("region", { name: "Holdings" }).locator("[data-slot=holding-row], [data-slot=cash-holding-row]")

/** A results card by its name ("Your money", "Money moved"…). */
export const resultsCard = (page: Page, name: string) => page.getByRole("region", { name })
