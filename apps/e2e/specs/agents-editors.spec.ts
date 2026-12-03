import { expect, test } from "../fixtures/test.ts"
import {
  canRules,
  glanceCard,
  glanceNumbers,
  neverRules,
  openFineTuning,
  openRule,
  rebalancerRules,
  reviewButton,
  ruleRow,
  startAgent,
  stockPickerRules
} from "../utils/agents.ts"

// A Stock picker of NVIDIA at its balanced preset, as the rules at a glance read it back: its three numbers above, then
// what its other rules let it do and its own limits (what every agent can never do is said once, below). It starts on
// Aerodrome only, with its weekly loss limit and neither Max in one stock nor Cash reserve.
const NUMBERS = ["$500", "$100", "No limit"]
const CAN = ["Trade through Aerodrome"]
const NEVER = [
  "Never trade more than 1% away from Chainlink's price",
  "Never lose more than $35 to prices in a week"
]

test.describe("rules step: presets", () => {
  for (
    const [template, amounts] of [
      // A rebalance moves a share of everything at once, so its presets have more room.
      ["Rebalancer", [
        "$500 a day $200 at once",
        "$2,000 a day $500 at once",
        "$5,000 a day $1,000 at once"
      ]],
      ["Stock picker", [
        "$200 a day $50 at once",
        "$500 a day $100 at once",
        "$1,000 a day $250 at once"
      ]],
      ["Weekly buyer", [
        "$200 a day $50 at once",
        "$500 a day $100 at once",
        "$500 a day $250 at once"
      ]],
      ["Stop-loss guard", ["No buys $50 at once", "No buys $100 at once", "No buys $250 at once"]]
    ] as const
  ) {
    test(`a ${template} offers its three presets, Balanced picked`, async ({ page, user: _user }) => {
      await startAgent(page, template)

      const presets = page.getByRole("radiogroup", { name: "Limit presets" }).getByRole("radio")
      await expect(presets.nth(0)).toHaveAccessibleName(`Careful Small, careful trades ${amounts[0]}`)
      await expect(presets.nth(1)).toHaveAccessibleName(`Balanced Most people start here ${amounts[1]}`)
      await expect(presets.nth(2)).toHaveAccessibleName(`Active More room, still capped ${amounts[2]}`)
      await expect(presets.nth(1)).toBeChecked()
    })
  }

  test("Careful sets its amounts", async ({ page, user: _user }) => {
    await stockPickerRules(page)

    await page.getByRole("radio", { name: /^Careful/ }).click()

    await expect(glanceNumbers(page)).toHaveText(["$200", "$50", "No limit"])
    await expect(neverRules(page)).toHaveText(NEVER.with(1, "Never lose more than $14 to prices in a week"))
  })

  test("a Weekly buyer's Active preset spends its capped $500 a day", async ({ page, user: _user }) => {
    await startAgent(page, "Weekly buyer")
    await page.getByRole("button", { name: "NVDA NVIDIA" }).click()

    await page.getByRole("radio", { name: /^Active/ }).click()

    await expect(page.getByRole("textbox", { name: "Most a day" })).toHaveValue("500")
    await openRule(page, "Most at once")
    await expect(page.getByRole("textbox", { name: "Most at once" })).toHaveValue("250")
    await expect(glanceNumbers(page)).toHaveText(["$500", "$250", "No limit"])
  })

  test("an amount changed by hand is custom", async ({ page, user: _user }) => {
    await stockPickerRules(page)

    await page.getByRole("textbox", { name: "Most a day" }).fill("300")

    await expect(page.getByText("Custom amounts.")).toBeVisible()
    await expect(page.getByRole("radiogroup", { name: "Limit presets" }).getByRole("radio", { checked: true }))
      .toHaveCount(0)
  })

  test("an agent from scratch has no presets", async ({ page, user: _user }) => {
    await startAgent(page, "Start from scratch")

    await expect(page.getByText("Start from a preset")).toBeHidden()
    await openFineTuning(page)
    for (const name of ["Max in one stock", "Cash reserve", "Target mix", "Stop-loss floor", "Share limits"]) {
      await expect(page.getByRole("switch", { name })).not.toBeChecked()
    }
    await expect(page.getByRole("switch", { name: "Weekly loss limit" })).toBeChecked()
    await expect(page.getByRole("switch", { name: "Fair price" })).toBeChecked()
    await expect(page.getByRole("switch", { name: "Trades while markets are closed" })).toBeChecked()
  })
})

test.describe("rules step: the rules it follows", () => {
  test("the rules every agent has carry a lock, not a switch", async ({ page, user: _user }) => {
    await stockPickerRules(page)
    await openFineTuning(page)

    // Most at once, then where it trades, trades a day and gas a day in the fine-tuning.
    await expect(page.getByRole("img", { name: "Every agent has this rule" })).toHaveCount(4)
  })

  test("each rule reads as what it does now", async ({ page, user: _user }) => {
    await stockPickerRules(page)

    await expect(ruleRow(page, "Most at once")).toHaveAccessibleName(
      "Most at once Trade up to $100 at once, and ask you before anything bigger."
    )
    await openFineTuning(page)
    await expect(ruleRow(page, "Gas a day")).toHaveAccessibleName("Gas a day Spend up to 0.038 ETH on gas a day.")
  })

  test("a rule that's off reads as what it would limit", async ({ page, user: _user }) => {
    await stockPickerRules(page)

    await expect(ruleRow(page, "Max in one stock")).toHaveAccessibleName(
      "Max in one stock The largest share of your money its trades may put in one stock."
    )
  })

  test("a Stock picker trades on Aerodrome only", async ({ page, user: _user }) => {
    await stockPickerRules(page)

    await expect(canRules(page)).toHaveText(CAN)
    await expect(neverRules(page)).toHaveText(NEVER)
  })

  test("turning on Max in one stock adds its rule at 30%", async ({ page, user: _user }) => {
    await stockPickerRules(page)

    await page.getByRole("switch", { name: "Max in one stock" }).click()

    await expect(neverRules(page)).toHaveText(NEVER.toSpliced(1, 0, "Never put over 30% of your money in one stock"))
    await expect(ruleRow(page, "Max in one stock")).toHaveAccessibleName(
      "Max in one stock Never put over 30% of your money in one stock."
    )
    await openRule(page, "Max in one stock")
    await expect(page.getByRole("textbox", { name: "Max in one stock" })).toHaveValue("30")
  })

  test("turning Max in one stock off again drops its rule and its editor", async ({ page, user: _user }) => {
    await stockPickerRules(page)
    await page.getByRole("switch", { name: "Max in one stock" }).click()

    await page.getByRole("switch", { name: "Max in one stock" }).click()

    await expect(neverRules(page)).toHaveText(NEVER)
    await expect(page.getByRole("textbox", { name: "Max in one stock" })).toBeHidden()
  })

  test("turning on Cash reserve adds its rule at 10%", async ({ page, user: _user }) => {
    await stockPickerRules(page)

    await page.getByRole("switch", { name: "Cash reserve" }).click()

    await expect(neverRules(page)).toHaveText(NEVER.toSpliced(1, 0, "Never leave less than 10% in cash"))
  })

  test("at the best price, the weekly loss limit can't be turned off", async ({ page, user: _user }) => {
    await stockPickerRules(page)
    await openRule(page, "Where it trades")

    await page.getByRole("group", { name: "Where it trades" }).getByRole("button", { name: "Best price" }).click()

    await expect(canRules(page)).toHaveText(["Trade through Aerodrome, KyberSwap and 0x"])
    const limit = page.getByRole("switch", { name: "Weekly loss limit" })
    await expect(limit).toBeDisabled()
    await expect(limit).toHaveAccessibleDescription("The best price needs it.")
  })

  test("an agent that sells can't turn off its weekly loss limit", async ({ page, user: _user }) => {
    await stockPickerRules(page)

    const limit = page.getByRole("switch", { name: "Weekly loss limit" })
    await expect(limit).toBeDisabled()
    await expect(limit).toHaveAccessibleDescription("An agent that sells needs it.")
  })

  test("buying only, turning off the weekly loss limit drops its rule", async ({ page, user: _user }) => {
    await stockPickerRules(page)
    await page.getByRole("button", { name: "Buy only" }).click()

    await page.getByRole("switch", { name: "Weekly loss limit" }).click()

    await expect(neverRules(page)).toHaveText(NEVER.toSpliced(1, 1))
  })

  test("adding Max in one stock to an agent from scratch adds its rule at 30%", async ({ page, user: _user }) => {
    await startAgent(page, "Start from scratch")
    await page.getByRole("button", { name: "NVDA NVIDIA" }).click()

    await page.getByRole("switch", { name: "Max in one stock" }).click()

    await expect(canRules(page)).toHaveText(CAN)
    await expect(neverRules(page)).toHaveText([
      "Never trade more than 1% away from Chainlink's price",
      "Never put over 30% of your money in one stock",
      "Never lose more than $17.50 to prices in a week"
    ])
  })

  test("turning off a Rebalancer's Target mix makes it buy and sell", async ({ page, user: _user }) => {
    await rebalancerRules(page)

    await page.getByRole("switch", { name: "Target mix" }).click()

    await expect(page.getByRole("button", { name: "Buy and sell", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true"
    )
    await expect(page.getByRole("switch", { name: "Target mix" })).toHaveAccessibleDescription(
      "Turning it on makes it trade only toward your mix."
    )
    await expect(glanceCard(page)).toContainText("Buys and sells")
    await expect(page.getByRole("button", { name: "Split evenly" })).toBeHidden()
  })

  test("turning Target mix back on brings its targets back", async ({ page, user: _user }) => {
    await rebalancerRules(page)
    await page.getByRole("switch", { name: "Target mix" }).click()

    await page.getByRole("switch", { name: "Target mix" }).click()

    await expect(page.getByRole("switch", { name: "Target mix" })).toHaveAccessibleDescription(
      "Turning it off lets it buy and sell freely instead."
    )
    await openRule(page, "Target mix")
    await expect(page.getByRole("textbox", { name: "Apple target, percent" })).toHaveValue("50")
  })

  test("a Target mix on an agent that only buys makes it buy and sell", async ({ page, user: _user }) => {
    await stockPickerRules(page)
    await page.getByRole("button", { name: "Buy only" }).click()

    await page.getByRole("switch", { name: "Target mix" }).click()

    await expect(page.getByRole("button", { name: "Buy and sell", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true"
    )
    await openRule(page, "Target mix")
    await expect(page.getByRole("textbox", { name: "Nvidia target, percent" })).toHaveValue("100")
  })
})

test.describe("rules step: stocks and direction", () => {
  test("no stock can't be reviewed", async ({ page, user: _user }) => {
    await startAgent(page, "Stock picker")

    await reviewButton(page).click()
    await expect(page.getByText("Pick at least one stock.")).toBeVisible()
    await expect(page.getByText("Fix what's marked to review it.")).toBeVisible()
  })

  test("before a stock, the glance asks for one", async ({ page, user: _user }) => {
    await startAgent(page, "Stock picker")

    await expect(glanceCard(page).getByText("No stocks yet. Pick the ones it may trade.")).toBeVisible()
  })

  test("each stock picked is a pill at a glance", async ({ page, user: _user }) => {
    await stockPickerRules(page)

    for (const stock of ["AAPL Apple", "AMZN Amazon", "MSFT Microsoft"]) {
      await page.getByRole("button", { name: stock }).click()
    }

    await expect(glanceCard(page).getByRole("list", { name: "Its stocks" }).getByRole("listitem")).toHaveText([
      "AAPL",
      "AMZN",
      "MSFT",
      "NVDA"
    ])
    await expect(reviewButton(page)).toBeEnabled()
  })

  test("Buy only buys", async ({ page, user: _user }) => {
    await stockPickerRules(page)

    await page.getByRole("button", { name: "Buy only" }).click()

    await expect(
      page.getByRole("button", { name: "About what it does: It only ever buys. It can never sell what you hold." })
    )
      .toBeVisible()
    await expect(glanceCard(page)).toContainText("Only buys")
    await expect(glanceNumbers(page)).toHaveText(NUMBERS)
  })

  test("Sell only sells and never spends", async ({ page, user: _user }) => {
    await stockPickerRules(page)

    await page.getByRole("button", { name: "Sell only" }).click()

    await expect(
      page.getByRole("button", {
        name: "About what it does: It only ever sells, so it never spends your cash. It comes with a weekly loss limit."
      })
    )
      .toBeVisible()
    await expect(page.getByText("It only sells, so it never spends.")).toBeVisible()
    await expect(page.getByRole("textbox", { name: "Most a day" })).toBeHidden()
    await expect(glanceCard(page)).toContainText("Only sells")
    await expect(glanceNumbers(page)).toHaveText(NUMBERS.with(0, "No buys"))
  })

  test("back from Sell only, it buys with the standard $250 a day", async ({ page, user: _user }) => {
    await stockPickerRules(page)
    await page.getByRole("textbox", { name: "Most a day" }).fill("400")
    await page.getByRole("button", { name: "Sell only" }).click()

    await page.getByRole("button", { name: "Buy and sell", exact: true }).click()

    await expect(page.getByRole("textbox", { name: "Most a day" })).toHaveValue("250")
    await expect(glanceNumbers(page)).toHaveText(NUMBERS.with(0, "$250"))
  })
})

test.describe("rules step: most a day", () => {
  test("a typed amount is what it may spend a day", async ({ page, user: _user }) => {
    await stockPickerRules(page)

    await page.getByRole("textbox", { name: "Most a day" }).fill("600")

    await expect(glanceNumbers(page)).toHaveText(NUMBERS.with(0, "$600"))
  })

  test("the slider moves it $10 at a time", async ({ page, user: _user }) => {
    await stockPickerRules(page)

    await page.getByRole("slider", { name: "Most a day" }).focus()
    await page.keyboard.press("ArrowRight")

    await expect(page.getByRole("textbox", { name: "Most a day" })).toHaveValue("510")
    await expect(glanceNumbers(page)).toHaveText(NUMBERS.with(0, "$510"))
  })

  test("$0 for an agent that buys can't be reviewed", async ({ page, user: _user }) => {
    await stockPickerRules(page)

    await page.getByRole("textbox", { name: "Most a day" }).fill("0")

    await reviewButton(page).click()
    await expect(page.getByText("Give it an amount a day to buy with.")).toBeVisible()
    await expect(page.getByText("Fix what's marked to review it.")).toBeVisible()
  })
})

test.describe("rules step: most at once", () => {
  test("Most at once is the most it trades alone", async ({ page, user: _user }) => {
    await stockPickerRules(page)

    await openRule(page, "Most at once")
    await page.getByRole("textbox", { name: "Most at once" }).fill("70")

    await expect(ruleRow(page, "Most at once")).toHaveAccessibleName(
      "Most at once Trade up to $70 at once, and ask you before anything bigger."
    )
    await expect(glanceNumbers(page)).toHaveText(NUMBERS.with(1, "$70"))
  })

  test("Most at once under $10 can't be reviewed", async ({ page, user: _user }) => {
    await stockPickerRules(page)

    await openRule(page, "Most at once")
    await page.getByRole("textbox", { name: "Most at once" }).fill("5")

    await reviewButton(page).click()
    await expect(page.getByText("At least $10.")).toBeVisible()
    await expect(page.getByText("Fix what's marked to review it.")).toBeVisible()
  })

  test("Most at once over the most a day can't be reviewed", async ({ page, user: _user }) => {
    await stockPickerRules(page)

    await openRule(page, "Most at once")
    await page.getByRole("textbox", { name: "Most at once" }).fill("600")

    await reviewButton(page).click()
    await expect(page.getByText("Can't be more than the most a day ($500).")).toBeVisible()
    await expect(page.getByText("Fix what's marked to review it.")).toBeVisible()
  })
})

test.describe("rules step: max in one stock and cash reserve", () => {
  test("a lower max in one stock is its rule", async ({ page, user: _user }) => {
    await stockPickerRules(page)
    await page.getByRole("switch", { name: "Max in one stock" }).click()

    await openRule(page, "Max in one stock")
    await page.getByRole("textbox", { name: "Max in one stock" }).fill("20")

    await expect(neverRules(page)).toHaveText(NEVER.toSpliced(1, 0, "Never put over 20% of your money in one stock"))
  })

  test("a max in one stock under 5% can't be reviewed", async ({ page, user: _user }) => {
    await stockPickerRules(page)
    await page.getByRole("switch", { name: "Max in one stock" }).click()

    await openRule(page, "Max in one stock")
    await page.getByRole("textbox", { name: "Max in one stock" }).fill("2")

    await reviewButton(page).click()
    await expect(page.getByText("Pick 5% to 100%.")).toBeVisible()
    await expect(page.getByText("Fix what's marked to review it.")).toBeVisible()
  })

  test("a max in one stock of 100% leaves no room for the cash reserve", async ({ page, user: _user }) => {
    await stockPickerRules(page)
    await page.getByRole("switch", { name: "Max in one stock" }).click()
    await page.getByRole("switch", { name: "Cash reserve" }).click()

    await openRule(page, "Max in one stock")
    await page.getByRole("textbox", { name: "Max in one stock" }).fill("100")

    await expect(neverRules(page)).toHaveText(NEVER.toSpliced(1, 0, "Never leave less than 10% in cash"))
    await reviewButton(page).click()
    await expect(page.getByText("Cash reserve plus max in one stock can't pass 100%.")).toBeVisible()
    await expect(page.getByText("Fix what's marked to review it.")).toBeVisible()
  })

  test("a larger cash reserve is its rule", async ({ page, user: _user }) => {
    await stockPickerRules(page)
    await page.getByRole("switch", { name: "Cash reserve" }).click()

    await openRule(page, "Cash reserve")
    await page.getByRole("textbox", { name: "Cash reserve" }).fill("25")

    await expect(neverRules(page)).toHaveText(NEVER.toSpliced(1, 0, "Never leave less than 25% in cash"))
  })

  test("a cash reserve of 0% has no rule", async ({ page, user: _user }) => {
    await stockPickerRules(page)
    await page.getByRole("switch", { name: "Cash reserve" }).click()

    await openRule(page, "Cash reserve")
    await page.getByRole("textbox", { name: "Cash reserve" }).fill("0")

    await expect(neverRules(page)).toHaveText(NEVER)
  })

  test("a cash reserve over 50% can't be reviewed", async ({ page, user: _user }) => {
    await stockPickerRules(page)
    await page.getByRole("switch", { name: "Cash reserve" }).click()

    await openRule(page, "Cash reserve")
    await page.getByRole("textbox", { name: "Cash reserve" }).fill("60")

    await reviewButton(page).click()
    await expect(page.getByText("Pick 0% to 50%.")).toBeVisible()
    await expect(page.getByText("Fix what's marked to review it.")).toBeVisible()
  })
})

test.describe("rules step: target mix", () => {
  test("it starts even, with no cash", async ({ page, user: _user }) => {
    await rebalancerRules(page)

    await openRule(page, "Target mix")
    await expect(page.getByRole("textbox", { name: "Apple target, percent" })).toHaveValue("50")
    await expect(page.getByRole("textbox", { name: "Nvidia target, percent" })).toHaveValue("50")
    await expect(page.getByRole("listitem").filter({ hasText: "Fills the rest" })).toContainText("0%")
    await expect(reviewButton(page)).toBeEnabled()
  })

  test("a stock over the max in one stock can't be reviewed", async ({ page, user: _user }) => {
    await rebalancerRules(page)
    await page.getByRole("switch", { name: "Max in one stock" }).click()

    await openRule(page, "Target mix")
    await page.getByRole("textbox", { name: "Apple target, percent" }).fill("40")
    await page.getByRole("textbox", { name: "Nvidia target, percent" }).fill("30")

    await reviewButton(page).click()
    await expect(page.getByText("Over your 30% max in one stock. Agents won't buy past 30%.")).toBeVisible()
    await expect(page.getByText("Fix what's marked to review it.")).toBeVisible()
  })

  test("cash under the cash reserve can't be reviewed", async ({ page, user: _user }) => {
    await rebalancerRules(page)
    await page.getByRole("switch", { name: "Cash reserve" }).click()

    await openRule(page, "Target mix")
    await page.getByRole("textbox", { name: "Apple target, percent" }).fill("50")
    await page.getByRole("textbox", { name: "Nvidia target, percent" }).fill("45")

    await reviewButton(page).click()
    await expect(page.getByText("Below your 10% cash reserve. Agents keep 10% anyway.")).toBeVisible()
    await expect(page.getByText("Fix what's marked to review it.")).toBeVisible()
  })

  test("a stock taken out of the mix asks for its target", async ({ page, user: _user }) => {
    await rebalancerRules(page)
    await openRule(page, "Target mix")

    await page.getByRole("button", { name: "Remove Nvidia" }).click()

    await reviewButton(page).click()
    await expect(page.getByText("Give every stock a target.")).toBeVisible()
    await expect(page.getByText("Fix what's marked to review it.")).toBeVisible()
  })

  test(
    "Split evenly keeps each stock within the max in one stock",
    async ({ page, user: _user }) => {
      await rebalancerRules(page)
      await page.getByRole("switch", { name: "Max in one stock" }).click()
      await openRule(page, "Target mix")
      await page.getByRole("textbox", { name: "Apple target, percent" }).fill("10")

      await page.getByRole("button", { name: "Split evenly" }).click()

      await expect(page.getByRole("textbox", { name: "Apple target, percent" })).toHaveValue("30")
      await expect(page.getByRole("textbox", { name: "Nvidia target, percent" })).toHaveValue("30")
      await expect(reviewButton(page)).toBeEnabled()
    }
  )

  test("a wider trigger waits for more drift", async ({ page, user: _user }) => {
    await rebalancerRules(page)
    await openRule(page, "Target mix")

    await page.getByRole("button", { name: "10%", exact: true }).click()

    await expect(page.getByRole("button", {
      name: "About rebalance when off by: It starts trading once your mix is 10% off target."
    })).toBeVisible()
    await expect(ruleRow(page, "Target mix")).toHaveAccessibleName(
      "Target mix Start rebalancing once your mix is 10% off target."
    )
  })
})

test.describe("rules step: fine-tuning", () => {
  test("Strict price protection is its price rule", async ({ page, user: _user }) => {
    await stockPickerRules(page)
    await openFineTuning(page)
    await openRule(page, "Fair price")

    await page.getByRole("button", { name: "Strict, 0.5%" }).click()

    await expect(page.getByRole("button", {
      name:
        "About furthest from chainlink's price: Every trade stays within 0.5% of Chainlink's price, and half that while markets are closed."
    })).toBeVisible()
    await expect(neverRules(page)).toHaveText(NEVER.with(0, "Never trade more than 0.5% away from Chainlink's price"))
  })

  test("waiting for markets to open", async ({ page, user: _user }) => {
    await stockPickerRules(page)
    await openFineTuning(page)

    await page.getByRole("switch", { name: "Trades while markets are closed" }).click()

    await expect(page.getByRole("switch", { name: "Trades while markets are closed" })).not.toBeChecked()
    await expect(page.getByRole("button", {
      name: "About trades while markets are closed: On weekends and holidays its trades wait for markets to open."
    })).toBeVisible()
  })

  test("a smaller weekly loss limit is its rule", async ({ page, user: _user }) => {
    await stockPickerRules(page)
    await openRule(page, "Weekly loss limit")

    await page.getByRole("textbox", { name: "Weekly loss limit" }).fill("20")

    await expect(neverRules(page)).toHaveText(NEVER.with(1, "Never lose more than $20 to prices in a week"))
  })

  test("fewer trades a day", async ({ page, user: _user }) => {
    await stockPickerRules(page)
    await openFineTuning(page)
    await openRule(page, "Trades a day")

    await page.getByRole("textbox", { name: "Trades a day" }).fill("3")

    await expect(glanceNumbers(page)).toHaveText(NUMBERS.with(2, "3"))
    await expect(ruleRow(page, "Trades a day")).toHaveAccessibleName("Trades a day Trade 3 times a day at most.")
  })

  test("one trade a day", async ({ page, user: _user }) => {
    await stockPickerRules(page)
    await openFineTuning(page)
    await openRule(page, "Trades a day")

    await page.getByRole("textbox", { name: "Trades a day" }).fill("1")

    await expect(ruleRow(page, "Trades a day")).toHaveAccessibleName("Trades a day Trade once a day at most.")
  })

  test("more than 2000 trades a day can't be reviewed", async ({ page, user: _user }) => {
    await stockPickerRules(page)
    await openFineTuning(page)
    await openRule(page, "Trades a day")

    await page.getByRole("textbox", { name: "Trades a day" }).fill("2001")

    await reviewButton(page).click()
    await expect(page.getByText("Pick 1 to 2000.")).toBeVisible()
    await expect(page.getByText("Fix what's marked to review it.")).toBeVisible()
  })
})

test.describe("rules step: gas a day", () => {
  test("a larger gas budget is what it may spend on gas", async ({ page, user: _user }) => {
    await stockPickerRules(page)
    await openRule(page, "Gas a day")

    await page.getByRole("textbox", { name: "Gas it may spend a day" }).fill("0.1")

    await expect(ruleRow(page, "Gas a day")).toHaveAccessibleName("Gas a day Spend up to 0.1 ETH on gas a day.")
  })

  test("more than 1 ETH of gas a day can't be reviewed", async ({ page, user: _user }) => {
    await stockPickerRules(page)
    await openRule(page, "Gas a day")

    await page.getByRole("textbox", { name: "Gas it may spend a day" }).fill("2")

    await reviewButton(page).click()
    await expect(page.getByText("Pick 0.001 ETH to 1 ETH.")).toBeVisible()
    await expect(page.getByText("Fix what's marked to review it.")).toBeVisible()
  })
})
