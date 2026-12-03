import { feeBpsOf, feeRateText } from "../../../lib/planOffers.ts"
import { appPageUrl, canonicalUrl, markdownPath, type Site, SITE_DESCRIPTION } from "../../../lib/seo/site.ts"

/** `/index.md`: the landing for agents, what bluechip is and how it works in words, then its questions and the ways in. */
export const landingMarkdown = (site: Site, questions: ReadonlyArray<readonly [string, string]>): string =>
  [
    "# bluechip",
    "",
    SITE_DESCRIPTION,
    "",
    "## How it works",
    "",
    "1. Sign up with Face ID: your device makes a passkey, and bluechip sets up a smart account on Base that only your " +
    "passkeys control. No password, no seed phrase, no email.",
    "2. Add cash: send USDC on Base to your account's address.",
    "3. Hire an agent: pick what it may trade and its rules (stocks, the most at once and a day, a weekly loss limit, the most in " +
    "one stock, a cash reserve), then lock them onchain with Face ID.",
    "4. Let it trade: Base checks every trade it sends against its rules and against Chainlink's price, and a trade " +
    "over its most at once waits for your approval.",
    "",
    "## What else it does",
    "",
    "- Automations: when something happens (a schedule, a price, your portfolio, the news), check what you asked, then " +
    "trade through an agent or ask you first.",
    "- Routes: each trade is quoted on Aerodrome (its own pool or a path through other pools), KyberSwap and 0x, " +
    "wherever its rules allow, and goes where it brings the most after gas.",
    "- The assistant: ask about your money, trade or set up an agent in plain words, in the app or in Telegram. " +
    "Nothing changes until you confirm it.",
    "- Recovery: a recovery key can replace lost passkeys after a 48-hour wait enforced onchain, which you can cancel.",
    "- Paper money: the same app on Base Sepolia with test USDC, at paper.bluechip.markets.",
    "",
    "## Pricing",
    "",
    `Each trade pays bluechip a small fee at your plan's rate: ${
      feeRateText(feeBpsOf("free"))
    } on Free, less on the paid plans, Plus and Pro, ` +
    `which are prepaid in USDC by the month or the year. Every plan, and what it costs you, is at ${
      canonicalUrl(markdownPath("/pricing"), site)
    }.`,
    "",
    "## Questions",
    "",
    ...questions.flatMap(([question, answer]) => [`### ${question}`, "", answer, ""]),
    "## Links",
    "",
    `- [Get started](${appPageUrl("/welcome", site)}): create an account with a passkey`,
    `- [Help](${canonicalUrl(markdownPath("/help"), site)}): how every part of bluechip works`,
    `- [Terms of use](${canonicalUrl(markdownPath("/legal/terms"), site)})`,
    `- [Risk disclosure](${canonicalUrl(markdownPath("/legal/risk"), site)})`,
    `- [Privacy policy](${canonicalUrl(markdownPath("/legal/privacy"), site)})`,
    ""
  ].join("\n")
