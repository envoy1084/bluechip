import { expect, test } from "../fixtures/test.ts"
import { createAgent } from "../utils/agents.ts"
import { ask, lastTurn, unique } from "../utils/assistant.ts"

test.describe("trade cards", () => {
  test("a buy through an agent, within its rules, is filled on the card", async ({ page, funded: _funded, replies }) => {
    const agent = await createAgent(page, { name: "Chip buyer" })
    await page.goto("/chat")
    const to = unique("Buy $20 of Nvidia with Chip buyer")

    await ask(page, replies, {
      to,
      rounds: [
        [{
          call: "proposeTrades",
          params: {
            agentId: agent.id,
            trades: [{ symbol: "NVDA", side: "buy", dollars: 20, shares: null, all: false, to: null }],
            reason: "You asked for $20 of Nvidia."
          }
        }],
        [{ text: "Chip buyer is on it, as the card shows." }]
      ]
    })

    await expect(lastTurn(page).getByRole("status").filter({ hasText: "Prepared the trade" })).toBeVisible()
    await expect(lastTurn(page).getByText("It's in your portfolio.")).toBeVisible()
  })

  test("your own buy waits for Face ID, then is filled", async ({ page, funded: _funded, replies }) => {
    const to = unique("Buy $20 of Nvidia for me")
    await ask(page, replies, {
      to,
      rounds: [
        [{
          call: "proposeTrades",
          params: {
            agentId: null,
            trades: [{ symbol: "NVDA", side: "buy", dollars: 20, shares: null, all: false, to: null }],
            reason: "You asked."
          }
        }],
        [{ text: "Approve it on the card." }]
      ]
    })
    const card = page.getByRole("region", { name: "Your trade" })
    await expect(card.getByText("Waiting for Face ID")).toBeVisible()
    await expect(card.getByText("Fair price check")).toBeVisible()

    await card.getByRole("button", { name: "Buy with Face ID" }).click()

    await expect(lastTurn(page).getByText("It's in your portfolio.")).toBeVisible()
    await expect(lastTurn(page).getByRole("link", { name: "View on BaseScan" })).toBeVisible()

    // Opened again, the card shows the trade as it ended, not a second Face ID.
    await page.reload()
    await expect(lastTurn(page).getByText("It's in your portfolio.")).toBeVisible()
    await expect(page.getByRole("button", { name: "Buy with Face ID" })).toHaveCount(0)
  })

  test("your plan of two buys is one card and one Face ID, and both fill", async ({ page, funded: _funded, replies }) => {
    const to = unique("Split $40 between Nvidia and Apple")
    await ask(page, replies, {
      to,
      rounds: [
        [{
          call: "proposeTrades",
          params: {
            agentId: null,
            trades: [
              { symbol: "NVDA", side: "buy", dollars: 20, shares: null, all: false, to: null },
              { symbol: "AAPL", side: "buy", dollars: 20, shares: null, all: false, to: null }
            ],
            reason: "You asked to split $40."
          }
        }],
        [{ text: "Both buys go together once you approve them." }]
      ]
    })
    const card = page.getByRole("region", { name: "Your trade" })
    await expect(card.getByText("Buy NVIDIA and Apple", { exact: true })).toBeVisible()
    await expect(card.getByRole("listitem")).toHaveCount(2)

    await card.getByRole("button", { name: "Confirm 2 trades with Face ID" }).click()

    // One outcome for the plan, not one per trade, and the same when the chat is opened again.
    await expect(lastTurn(page).getByText("They're in your portfolio.")).toBeVisible()
    await expect(lastTurn(page).getByText("It's in your portfolio.")).toHaveCount(0)
    await page.reload()
    await expect(lastTurn(page).getByText("They're in your portfolio.")).toBeVisible()
    await expect(lastTurn(page).getByRole("button", { name: /Face ID/ })).toHaveCount(0)
  })

  test("a turn that trades shows what it read in its tool rows, not as cards", async ({ page, funded: _funded, replies }) => {
    const to = unique("Put $20 into Nvidia")
    await ask(page, replies, {
      to,
      rounds: [
        [{ call: "getPortfolio", params: {} }],
        [{
          call: "proposeTrades",
          params: {
            agentId: null,
            trades: [{ symbol: "NVDA", side: "buy", dollars: 20, shares: null, all: false, to: null }],
            reason: "You asked."
          }
        }],
        [{ text: "Here's $20 of Nvidia for your Face ID." }]
      ]
    })

    await expect(lastTurn(page).getByRole("region", { name: "Your trade" })).toBeVisible()
    await expect(lastTurn(page).getByRole("status").filter({ hasText: "Read your portfolio" })).toBeVisible()
    await expect(lastTurn(page).getByRole("region", { name: "Your portfolio" })).toHaveCount(0)
  })
})

test.describe("research cards", () => {
  test("the pages a web search read are cited as links", async ({ page, user: _user, replies }) => {
    const to = unique("What did Nvidia report last quarter?")

    await ask(page, replies, {
      to,
      rounds: [[
        {
          search: "Nvidia quarterly results",
          results: [
            { url: "https://example.com/nvidia-q3", title: "Nvidia Q3", citedText: "Revenue rose 60%." },
            { url: "https://www.example.org/chips", title: "Chip makers" }
          ]
        },
        { text: "Revenue rose, as the pages on the card say." }
      ]]
    })

    const card = page.getByRole("region", { name: "From the web" })
    await expect(card.getByText("Not checked by bluechip")).toBeVisible()
    await expect(card.getByText("Searched for “Nvidia quarterly results”")).toBeVisible()
    await expect(card.getByRole("link", { name: "Nvidia Q3" })).toHaveAttribute("href", "https://example.com/nvidia-q3")
    await expect(card.getByText("Revenue rose 60%.")).toBeVisible()
    await expect(card.getByRole("link", { name: "Chip makers" })).toHaveAttribute(
      "href",
      "https://www.example.org/chips"
    )
    await expect(card.getByText("example.org", { exact: true })).toBeVisible()
  })
})

test.describe("template cards", () => {
  const saveSteady = (to: string) => ({
    to,
    rounds: [
      [{
        call: "saveTemplate",
        params: {
          name: "Steady picks",
          agentId: null,
          draft: { template: "stockPicker", preset: "conservative", stocks: ["AAPL"] }
        }
      }],
      [{ text: "Confirm on the card to save it." }]
    ]
  })

  test("a confirmed template is offered when you make an agent", async ({ page, user: _user, replies }) => {
    await ask(page, replies, saveSteady(unique("Save a careful Apple template")))
    const card = page.getByRole("region", { name: "Template" })
    await expect(card.getByText("Waiting for you")).toBeVisible()

    await card.getByRole("button", { name: "Save template" }).click()

    await expect(card.getByText("It's in your templates for the next agent.")).toBeVisible()
    await card.getByRole("link", { name: "Start an agent" }).click()
    await expect(page).toHaveURL(/\/agents\/new$/)
    await expect(page.getByRole("radio", { name: /^Steady picks/ })).toBeVisible()
  })

  test("a template left with Not now isn't saved", async ({ page, user: _user, replies }) => {
    await ask(page, replies, saveSteady(unique("Maybe save a careful Apple template")))
    const card = page.getByRole("region", { name: "Template" })

    await card.getByRole("button", { name: "Not now" }).click()

    await expect(card.getByText("Dismissed", { exact: true })).toBeVisible()
    await page.goto("/agents/new")
    await expect(page.getByRole("radio", { name: /^Stock picker/ })).toBeVisible()
    await expect(page.getByRole("radio", { name: /^Steady picks/ })).toBeHidden()
  })
})

test.describe("automation cards", () => {
  // The draft as the model writes it: amounts as strings of USDC units, percentages in basis points.
  const weeklyApple = {
    name: "Weekly Apple",
    agentId: null,
    trigger: { type: "schedule", config: { days: ["monday"], time: "10:00", timeZone: "America/New_York" } },
    conditions: [],
    action: { type: "buy", config: { amount: "50000000", split: [{ symbol: "AAPL", weight: 10_000 }] } },
    settings: {
      cooldownMinutes: 60,
      maxFires: null,
      expiresAt: null,
      quietHours: null,
      marketHoursOnly: null,
      actDirectly: false
    }
  }
  const drafted = (to: string) => ({
    to,
    rounds: [
      [{ call: "createAutomation", params: { draft: weeklyApple, automationId: null } }],
      [{ text: "Save it on the card." }]
    ]
  })

  test("an automation from words reads back in a sentence, and is on once saved", async ({ page, user: _user, replies }) => {
    await ask(page, replies, drafted(unique("Every Monday buy $50 of Apple")))
    const card = page.getByRole("region", { name: "New automation" })
    await expect(card.getByText("Every Monday at 10:00 New York time, buy $50 of Apple.")).toBeVisible()
    await expect(card.getByText("Nothing runs until you save it.", { exact: false })).toBeVisible()

    await card.getByRole("button", { name: "Save automation" }).click()

    await expect(card.getByRole("status").filter({ hasText: "Weekly Apple is on" })).toBeVisible()
    await card.getByRole("link", { name: "See it" }).click()
    await expect(page.getByRole("heading", { level: 1, name: "Weekly Apple" })).toBeVisible()
  })

  test("an automation left with Not now isn't saved", async ({ page, user: _user, replies }) => {
    await ask(page, replies, drafted(unique("Maybe buy $50 of Apple every Monday")))
    const card = page.getByRole("region", { name: "New automation" })

    await card.getByRole("button", { name: "Not now" }).click()

    await expect(card.getByText("You left it as it was. Nothing was saved.")).toBeVisible()
    await page.goto("/automations")
    await expect(page.getByRole("heading", { name: "No automations yet" })).toBeVisible()
  })

  test("pausing an automation from words is done on the card", async ({ page, user: _user, replies }) => {
    await ask(page, replies, drafted(unique("Buy $50 of Apple each Monday")))
    await page.getByRole("region", { name: "New automation" }).getByRole("button", { name: "Save automation" }).click()
    await page.getByRole("link", { name: "See it" }).click()
    const automationId = new URL(page.url()).pathname.split("/").at(-1)!
    await page.goto("/chat")

    await ask(page, replies, {
      to: unique("Pause Weekly Apple"),
      rounds: [
        [{ call: "pauseAutomation", params: { automationId, resume: false } }],
        [{ text: "Confirm on the card." }]
      ]
    })
    const card = page.getByRole("region", { name: "Pause" })
    await card.getByRole("button", { name: "Pause Weekly Apple" }).click()

    await expect(card.getByRole("status").filter({ hasText: "Weekly Apple is paused" })).toBeVisible()
    await page.goto(`/automations/${automationId}`)
    await expect(page.getByRole("region", { name: "What it does" })).toContainText("Paused")
  })
})
