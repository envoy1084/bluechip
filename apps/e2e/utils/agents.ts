// Agents made the way a person makes one: the new agent flow, locked with the page's passkey.
import { expect, type Locator, type Page } from "@playwright/test"
import type { Authenticator } from "../fixtures/authenticator.ts"

interface NewAgent {
  /** The template's name as the picker shows it ("Stock picker", "Weekly buyer", "Start from scratch"…). */
  readonly template?: string
  /** The stocks it trades, by symbol and name as the stock buttons read ("NVDA NVIDIA"). */
  readonly stocks?: ReadonlyArray<string>
  readonly name?: string
  /** "Ask you above": the largest trade it makes without your approval, in dollars. */
  readonly askAbove?: number
  /** The most it may spend on buys in a day, in dollars (the template's otherwise). */
  readonly dailyBudget?: number
  /** Where it may trade, as "Where it trades" names its venues ("Aerodrome pool", "KyberSwap"…); every one otherwise. */
  readonly venues?: ReadonlyArray<Venue>
  /** Turns off "Max in one stock" and "Cash reserve", the rules that value your whole portfolio. */
  readonly anyMix?: boolean
}

/** The venues "Where it trades" offers. */
export type Venue = "Aerodrome pool" | "Aerodrome path" | "KyberSwap" | "0x"

const VENUES: ReadonlyArray<Venue> = ["Aerodrome pool", "Aerodrome path", "KyberSwap", "0x"]

/** Opens the rules step of a new agent from `template`. */
export const startAgent = async (page: Page, template = "Stock picker") => {
  await page.goto("/agents/new")
  await page.getByRole("radio", { name: new RegExp(`^${template}`) }).click()
  await page.getByRole("button", { name: "Continue" }).click()
  await expect(page.getByRole("heading", { name: "Its limits" })).toBeVisible()
}

/** Opens a rule's row on the rules step (folded to a line until opened) so its fields can be set. */
export const openRule = async (page: Page, title: string) => {
  const trigger = page.locator("[data-slot='policy-row']").getByRole("button", { name: new RegExp(`^${title}`) })
  // Where it trades, fair price, slippage, trades and gas a day sit in Fine-tuning, folded until opened.
  if ((await trigger.count()) === 0) await openFineTuning(page)
  if ((await trigger.getAttribute("aria-expanded")) !== "true") await trigger.click()
}

/** Opens the rules step's Fine-tuning: fair price, weekly slippage and trades a day. */
export const openFineTuning = async (page: Page) => {
  const trigger = page.getByRole("button", { name: /^Fine-tuning/ })
  if ((await trigger.getAttribute("aria-expanded")) !== "true") await trigger.click()
}

/**
 * Gives each of a Stop-loss guard's stocks ("AAPL Apple") the floor `price`: the guard starts with its floor on, and
 * can't be reviewed until every stock has one.
 */
export const setFloors = async (page: Page, stocks: ReadonlyArray<string>, price = 100) => {
  await openRule(page, "Stop-loss floor")
  for (const stock of stocks) {
    await page.getByRole("textbox", { name: `${stock.slice(stock.indexOf(" ") + 1)} floor`, exact: true })
      .fill(String(price))
  }
}

/** Sets an agent's rules and opens its review, named `agent.name` when given. */
const reviewAgent = async (page: Page, agent: NewAgent) => {
  await startAgent(page, agent.template)
  const stocks = agent.stocks ?? ["NVDA NVIDIA"]
  for (const stock of stocks) await page.getByRole("button", { name: stock }).click()
  if (agent.template === "Stop-loss guard") await setFloors(page, stocks)
  if (agent.dailyBudget !== undefined) {
    await page.getByRole("textbox", { name: "Daily budget" }).fill(String(agent.dailyBudget))
  }
  if (agent.venues !== undefined) {
    await openRule(page, "Where it trades")
    const venues = page.getByRole("group", { name: "Venues" })
    for (const venue of VENUES) {
      // A venue is named alone, or with a note after it ("Aerodrome path (multi-hop)").
      await venues.getByRole("checkbox", { name: new RegExp(`^${venue}( |$)`) }).setChecked(
        agent.venues.includes(venue)
      )
    }
  }
  if (agent.anyMix === true) {
    await page.getByRole("switch", { name: "Max in one stock" }).setChecked(false)
    await page.getByRole("switch", { name: "Cash reserve" }).setChecked(false)
  }
  if (agent.askAbove !== undefined) {
    await openRule(page, "Trade size")
    await page.getByRole("textbox", { name: "Ask you above" }).fill(String(agent.askAbove))
  }

  await page.getByRole("button", { name: "Review" }).click()
  if (agent.name !== undefined) await page.getByRole("textbox", { name: "Name" }).fill(agent.name)
}

/** Makes an agent and locks it with Face ID; resolves on its page, with its id. */
export const createAgent = async (page: Page, agent: NewAgent = {}): Promise<{ readonly id: string }> => {
  await reviewAgent(page, agent)
  await page.getByRole("button", { name: "Lock these rules with Face ID" }).click()
  await expect(page.getByRole("heading", { name: / is live$/ })).toBeVisible()

  await page.getByRole("link", { name: /^Go to / }).click()
  await expect(page).toHaveURL(/\/agents\/agent_[0-9a-z]+$/)
  return { id: agentIdOf(page) }
}

/**
 * Makes a draft: the review's Face ID is cancelled, which saves the agent unlocked. Face ID works again afterwards;
 * resolves on the draft's page, with its id.
 */
export const createDraft = async (
  page: Page,
  authenticator: Authenticator,
  agent: NewAgent & { readonly name: string }
): Promise<{ readonly id: string }> => {
  await reviewAgent(page, agent)
  await authenticator.setVerified(false)
  await page.getByRole("button", { name: "Lock these rules with Face ID" }).click()
  await expect(page.getByText("You cancelled Face ID. Nothing changed.")).toBeVisible()
  await authenticator.setVerified(true)

  await page.goto("/agents")
  await page.getByRole("link", { name: new RegExp(`^${agent.name} `) }).click()
  await expect(page.getByText(`${agent.name} isn't locked yet`)).toBeVisible()
  return { id: agentIdOf(page) }
}

const agentIdOf = (page: Page): string => new URL(page.url()).pathname.split("/").at(-1)!

/** A rule's row header on the rules step: its title, what it does now in a sentence, and Edit when it carries it. */
export const ruleRow = (page: Page, title: string): Locator =>
  page.locator("[data-slot='policy-row']").getByRole("button", { name: new RegExp(`^${title}`) })

/** The three numbers of the rules at a glance: a day, per trade, trades a day. */
export const glanceNumbers = (page: Page): Locator =>
  page.getByRole("region", { name: "Its rules at a glance" }).getByRole("definition")

/** The sentences of the "It can" half of the rules at a glance on the page (one card per screen). */
export const canRules = (page: Page): Locator =>
  page.getByRole("list", { name: "It can", exact: true }).first().getByRole("listitem")

/** The sentences of the "It can never" half of the rules at a glance on the page. */
export const neverRules = (page: Page): Locator =>
  page.getByRole("list", { name: "It can never", exact: true }).first().getByRole("listitem")

/** The agent state pill in the page's main area ("Active", "Paused", "Not locked yet"…). */
export const statePill = (page: Page): Locator => page.getByRole("main").locator("[data-slot='agent-status']")

const DAY = 24 * 60 * 60 * 1000

/** A day as the agent screens say it ("24 Feb"), `days` from now. */
export const dayFromNow = (days: number): string =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(new Date(Date.now() + days * DAY))

/** A moment `days` from now. */
export const daysFromNow = (days: number): Date => new Date(Date.now() + days * DAY)

/** The rules step of a Stock picker of NVIDIA. */
export const stockPickerRules = async (page: Page) => {
  await startAgent(page, "Stock picker")
  await page.getByRole("button", { name: "NVDA NVIDIA" }).click()
}

/** The rules step of a Rebalancer of Apple and NVIDIA: 30% each, 40% cash. */
export const rebalancerRules = async (page: Page) => {
  await startAgent(page, "Rebalancer")
  await page.getByRole("button", { name: "NVDA NVIDIA" }).click()
  await page.getByRole("button", { name: "AAPL Apple" }).click()
}

/** The rules step's Review button. */
export const reviewButton = (page: Page) => page.getByRole("button", { name: "Review" })

/** The rules at a glance, on the rules step or an agent's page. */
export const glanceCard = (page: Page) => page.getByRole("region", { name: "Its rules at a glance" })

/** A Stock picker of NVIDIA, live, at its rules step to change them. */
export const editAgent = async (page: Page, template = "Stock picker", stocks = ["NVDA NVIDIA"]) => {
  const agent = await createAgent(page, { template, stocks, name: "Edited one" })
  await page.getByRole("button", { name: "Edit rules" }).click()
  await expect(page).toHaveURL(/\/edit$/)
  await expect(page.getByRole("heading", { name: "Its limits" })).toBeVisible()
  return agent
}

/** The rules at a glance's daily budget ("A day $100"). */
export const aDay = (page: Page) =>
  page.getByRole("region", { name: "Its rules at a glance" }).getByText(/^A day/).locator("..")

/** The changes an edit's review lists, one row per rule. */
export const changeRows = (page: Page) => page.getByRole("main").getByRole("list").first().getByRole("listitem")

/** Reviews a Stock picker of Apple spending $400 a day, and saves its rules as `name`. */
export const saveTemplate = async (page: Page, name: string) => {
  await startAgent(page, "Stock picker")
  await page.getByRole("button", { name: "AAPL Apple" }).click()
  await page.getByRole("textbox", { name: "Daily budget" }).fill("400")
  await page.getByRole("button", { name: "Review" }).click()

  await page.getByRole("button", { name: "Save as template" }).click()
  await page.getByRole("textbox", { name: "Template name" }).fill(name)
  await page.getByRole("button", { name: "Save", exact: true }).click()
  await expect(page.getByText(`Saved as ${name}. It's with your templates for the next agent.`)).toBeVisible()
}

/** Each time its rules were locked, changed, renewed or ran out, newest first: its History tab narrowed to Rules. */
export const rulesHistory = async (page: Page): Promise<Locator> => {
  await page.getByRole("link", { name: "History" }).click()
  const history = page.getByRole("region", { name: "History" })
  await history.getByRole("tablist", { name: "Show" }).getByRole("tab", { name: /^Rules/ }).click()
  return history.getByRole("listitem")
}
