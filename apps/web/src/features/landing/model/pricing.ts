// The pricing page's words: how bluechip's fee is taken (with examples worked by the domain's own math), short
// answers about paying for a plan, and the page as Markdown for agents (`/pricing.md`).
import { Usdc } from "@bluechip/domain/market/Units"
import { buyOf, feeOn } from "@bluechip/domain/trading/Fees"
import { formatMoney } from "@bluechip/ui/lib/format"
import { usdcDollars } from "../../../lib/amounts.ts"
import {
  breakEvenOf,
  comparisonRows,
  dollarsText,
  feeBpsOf,
  feeRateText,
  PLAN_NAMES,
  PLAN_PITCHES,
  planHighlights,
  planTitle,
  priceText
} from "../../../lib/planOffers.ts"
import { appPageUrl, canonicalUrl, markdownPath, type Site } from "../../../lib/seo/site.ts"

/** What search results and link previews say about the pricing page. */
export const PRICING_DESCRIPTION =
  "bluechip's plans: Free, Plus and Pro, each with a lower fee per trade and higher limits. Prepaid in USDC, by the month or the year, with no automatic renewal."

const money = (usdc: bigint) => formatMoney(usdcDollars(usdc))
const dollars = (amount: number) => Usdc.make(BigInt(amount * 1_000_000))

const freeBps = feeBpsOf("free")
const fiftyBuy = buyOf(dollars(50), freeBps)

/** How the fee is taken from each kind of trade, each with an example on Free, worked by the domain's math. */
export const FEE_WAYS: ReadonlyArray<{ readonly title: string; readonly text: string }> = [
  {
    title: "A buy",
    text: `Pays it from what you put in, so the amount you choose is what you spend. $50 of Nvidia on Free buys ${
      money(fiftyBuy.amountIn)
    } of shares and pays ${money(fiftyBuy.fee)}.`
  },
  {
    title: "A sale",
    text:
      `Pays it from what the sale brings, on the least the trade accepts. Selling $100 of shares on Free pays at most ${
        money(feeOn(dollars(100), freeBps))
      }.`
  },
  {
    title: "A switch",
    text: "Moving from one stock to another pays it from your cash, on the value of what it sells."
  },
  {
    title: "Several trades at once",
    text:
      `A plan of trades, or an automation's run, pays once, on its larger side: $200 of sales and $180 of buys pay on the $200, ${
        money(feeOn(dollars(200), freeBps))
      } on Free.`
  }
]

/** What the fee never touches. */
export const FEE_NEVER =
  "Adding cash, withdrawing it and the gas bluechip sponsors carry no fee. Your agents' trades pay the same rate as yours."

/** Short answers about paying for a plan: the page's questions, and its Markdown twin's. */
export const PRICING_QUESTIONS: ReadonlyArray<readonly [string, string]> = [
  [
    "How do I pay?",
    "In USDC from your bluechip account, with one Face ID. The payment goes to bluechip's treasury on Base, and its gas is sponsored."
  ],
  [
    "Does a plan renew by itself?",
    "No. A plan runs for the month or year you paid for, then ends. bluechip reminds you a week and a day before, and you pay again from your plan page to keep it."
  ],
  [
    "What does a year cost?",
    `Ten months: Plus is ${priceText("plus", "year")} and Pro ${priceText("pro", "year")}, paid at once.`
  ],
  [
    "What happens when I upgrade?",
    "A larger plan starts as soon as its payment lands. The part of your current plan you haven't used is taken off its price."
  ],
  [
    "And when I move to a smaller plan?",
    "It starts when your current plan ends. You pay for it now, and nothing changes until then. Paying for the plan you're on again adds a month or a year after it."
  ],
  [
    "What happens when a plan ends?",
    "You're back on Free. Nothing is deleted or paused: your agents and automations stay as they are, and Free's limits apply to anything new."
  ],
  [
    "Can I get a refund?",
    "No. A payment buys its month or year in full. The only credit is the unused part of a smaller plan when you upgrade."
  ],
  [
    "Who pays for gas?",
    "bluechip sponsors your trades' gas up to your plan's monthly budget, and always sponsors your own trades, approvals, withdrawals and safety actions. Past the budget, an agent's trades pay their gas from your cash or wait for next month, as your gas setting says."
  ],
  [
    "Can I try a paid plan on paper money?",
    "Yes. On paper money you pay for Plus or Pro with test USDC, the same way."
  ]
]

/** When each paid plan pays for itself, by the month: "Plus costs less than Free from $6,000 traded a month." */
export const breakEvenLines = (): ReadonlyArray<string> => {
  const plus = breakEvenOf("plus", "free", "month")
  const pro = breakEvenOf("pro", "free", "month")
  const proOverPlus = breakEvenOf("pro", "plus", "month")
  return [
    ...(plus === null ? [] : [`Plus costs less than Free from ${dollarsText(plus)} traded a month.`]),
    ...(pro === null ? [] : [`Pro costs less than Free from ${dollarsText(pro)} traded a month.`]),
    ...(proOverPlus === null ? [] : [`Pro costs less than Plus from ${dollarsText(proOverPlus)} traded a month.`])
  ]
}

/** `/pricing.md`: the plans, what each includes, how the fee works and the questions, for agents. */
export const pricingMarkdown = (site: Site): string =>
  [
    "# Pricing",
    "",
    PRICING_DESCRIPTION,
    "",
    "## Plans",
    "",
    ...PLAN_NAMES.flatMap((plan) => [
      `### ${planTitle(plan)}`,
      "",
      PLAN_PITCHES[plan],
      "",
      `- Price: ${plan === "free" ? "free" : `${priceText(plan, "month")}, or ${priceText(plan, "year")}`}`,
      `- bluechip fee: ${feeRateText(feeBpsOf(plan))} of each trade`,
      ...planHighlights(plan).map((line) => `- ${line}`),
      ""
    ]),
    "## Everything each plan includes",
    "",
    "| | Free | Plus | Pro |",
    "| --- | --- | --- | --- |",
    ...comparisonRows().map((row) => `| ${row.label} | ${row.values.free} | ${row.values.plus} | ${row.values.pro} |`),
    "",
    "## When a paid plan pays for itself",
    "",
    ...breakEvenLines().map((line) => `- ${line}`),
    "",
    "## How the fee works",
    "",
    ...FEE_WAYS.map((way) => `- ${way.title}: ${way.text}`),
    "",
    FEE_NEVER,
    "",
    "## Questions",
    "",
    ...PRICING_QUESTIONS.flatMap(([question, answer]) => [`### ${question}`, "", answer, ""]),
    "## Links",
    "",
    `- [Get started](${appPageUrl("/welcome", site)}): create an account with a passkey`,
    `- [Fees and plans](${canonicalUrl(markdownPath("/help/fees-and-plans"), site)}): the help article`,
    `- [Terms of use](${canonicalUrl(markdownPath("/legal/terms"), site)})`,
    ""
  ].join("\n")
