import { assert, describe, it } from "@effect/vitest"
import { breakEvenLines, FEE_WAYS, pricingMarkdown } from "../../../../../src/features/landing/model/pricing.ts"
import { siteOf } from "../../../../../src/lib/seo/site.ts"

describe("FEE_WAYS", () => {
  it("each kind of trade, its example worked on Free's rate", () => {
    assert.deepStrictEqual(FEE_WAYS.map((way) => way.text), [
      "Pays it from what you put in, so the amount you choose is what you spend. $50 of Nvidia on Free buys $49.85 of shares and pays $0.15.",
      "Pays it from what the sale brings, on the least the trade accepts. Selling $100 of shares on Free pays at most $0.30.",
      "Moving from one stock to another pays it from your cash, on the value of what it sells.",
      "A plan of trades, or an automation's run, pays once, on its larger side: $200 of sales and $180 of buys pay on the $200, $0.60 on Free."
    ])
  })
})

describe("breakEvenLines", () => {
  it("when each paid plan pays for itself, by the month", () => {
    assert.deepStrictEqual(breakEvenLines(), [
      "Plus costs less than Free from $6,000 traded a month.",
      "Pro costs less than Free from $11,600 traded a month.",
      "Pro costs less than Plus from $20,000 traded a month."
    ])
  })
})

describe("pricingMarkdown", () => {
  const markdown = pricingMarkdown(siteOf("base", undefined))

  it("starts with its title", () => {
    assert.strictEqual(markdown.split("\n")[0], "# Pricing")
  })

  it("each plan with its price and fee, from the catalog", () => {
    assert.include(
      markdown,
      "### Plus\n\nFor a few agents trading every week, at half the fee.\n\n- Price: $9 a month, or $90 a year\n- bluechip fee: 0.15% of each trade"
    )
  })

  it("the comparison's first row is the fee", () => {
    assert.include(markdown, "| bluechip fee | 0.30% | 0.15% | 0.05% |")
  })

  it("links the help article on production's site", () => {
    assert.include(markdown, "(https://bluechip.markets/help/fees-and-plans.md)")
  })
})
