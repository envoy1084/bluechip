/**
 * What the bot says on its own: to a chat that isn't linked, after linking, and to its commands (your portfolio,
 * your agents, help). Every number comes from bluechip's records.
 *
 * @since 0.0.0
 */
import type { Agent } from "../agents/Agent.ts"
import type { StockSymbol } from "../market/Market.ts"
import { formatShareCount } from "../policies/Format.ts"
import type { Portfolio } from "../portfolio/Portfolio.ts"
import { escapeMarkdown } from "./ChatCards.ts"

/**
 * The only reply a chat that isn't linked gets: how to link it. Never any account's data.
 *
 * @stability unstable
 * @category replies
 * @since 0.0.0
 */
export const NOT_LINKED = "This chat isn't linked to a bluechip account. In bluechip, open Settings, then " +
  "Notifications, and choose Link Telegram: send me the code it shows."

/**
 * What a chat is told once on paper money, when it links, so nobody takes its test dollars for real ones.
 *
 * @stability unstable
 * @category replies
 * @since 0.0.0
 */
export const PAPER_MONEY = "This is paper money: test dollars on Base Sepolia at live prices, worth nothing."

/**
 * The reply to a code that's wrong, used or expired.
 *
 * @stability unstable
 * @category replies
 * @since 0.0.0
 */
export const CODE_REFUSED = "That code didn't work: it may have expired (codes last 10 minutes) or been used. " +
  "Make a new one in bluechip and send it here."

/**
 * The reply once a chat is linked.
 *
 * @stability unstable
 * @category replies
 * @since 0.0.0
 */
export const LINKED = "**Linked to your bluechip account.**\nAsk me about your portfolio, agents and stocks, or send " +
  "/help. Anything that needs Face ID finishes in the app."

/**
 * The reply to a chat linked only in a private chat: links work one person at a time.
 *
 * @stability unstable
 * @category replies
 * @since 0.0.0
 */
export const PRIVATE_ONLY = "Link bluechip in a private chat with me, not in a group."

/**
 * The reply after unlinking from the chat.
 *
 * @stability unstable
 * @category replies
 * @since 0.0.0
 */
export const UNLINKED = "This chat is unlinked from your bluechip account. Link it again from bluechip's Settings."

/**
 * The reply while the assistant is still answering the chat's last message.
 *
 * @stability unstable
 * @category replies
 * @since 0.0.0
 */
export const BUSY = "I'm still answering your last message. Ask again once I'm done."

/**
 * What the bot can do, for `/help`.
 *
 * @stability unstable
 * @category replies
 * @since 0.0.0
 */
/**
 * How to send feedback from a chat, when `/feedback` came without words.
 *
 * @stability unstable
 * @category replies
 * @since 0.0.0
 */
export const FEEDBACK_HOW = "Write it after the command, like: /feedback The pause button didn't answer."

/**
 * The reply once feedback is sent.
 *
 * @stability unstable
 * @category replies
 * @since 0.0.0
 */
export const FEEDBACK_THANKS = "Thanks, bluechip's team will read it."

/**
 * The reply when an account has sent a day's worth of feedback.
 *
 * @stability unstable
 * @category replies
 * @since 0.0.0
 */
export const FEEDBACK_TOO_MUCH = "That's a lot of feedback for one day. Send more tomorrow."

export const HELP = [
  "Ask me anything you'd ask bluechip's assistant: prices, your portfolio, your agents, a trade.",
  "",
  "- /portfolio: your cash, stocks and total value",
  "- /agents: your agents and how they stand",
  "- /pause: pause one agent",
  "- /pause\\_all: pause every agent at once",
  "- /cancel\\_recovery: cancel a recovery of your account you didn't ask for",
  "- /unlink: unlink this chat",
  "- /feedback: tell bluechip's team what went wrong, or an idea",
  "",
  "An agent trades only inside its rules. Anything beyond them, and anything you sign, finishes in the app with " +
  "Face ID."
].join("\n")

const centsFormat = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" })

const dollars = (usdc: bigint) => centsFormat.format(Number(usdc) / 1e6)

/**
 * Your portfolio in a message: the total, cash, and each holding with its value.
 *
 * **Example** (Cash only)
 *
 * ```ts import.meta.vitest
 * import { chatPortfolio } from "@bluechip/domain/channels/ChatReplies"
 *
 * chatPortfolio({ value: 120_500_000n, cash: 120_500_000n, holdings: [] } as never, () => "")
 * // => "**Total value: $120.50**\nCash: $120.50\nNo stocks yet."
 * ```
 *
 * @stability unstable
 * @category replies
 * @since 0.0.0
 */
export const chatPortfolio = (
  portfolio: Pick<Portfolio, "value" | "cash" | "holdings">,
  stock: (symbol: StockSymbol) => string
): string => {
  const lines = portfolio.holdings.map((holding) => {
    return `- ${stock(holding.symbol)}: ${dollars(holding.value)}, ${formatShareCount(Number(holding.shares) / 1e8)}`
  })
  return [
    `**Total value: ${dollars(portfolio.value)}**`,
    `Cash: ${dollars(portfolio.cash)}`,
    ...(lines.length === 0 ? ["No stocks yet."] : lines)
  ].join("\n")
}

/**
 * How an agent stands, in a word or two.
 *
 * @stability unstable
 * @category replies
 * @since 0.0.0
 */
export const agentStanding = (agent: Pick<Agent, "status" | "paused">): string => {
  if (agent.status === "active" && agent.paused) return "paused"
  const words: Readonly<Record<Agent["status"], string>> = {
    draft: "not locked yet",
    locking: "locking on Base",
    active: "trading",
    updating: "changing on Base",
    removing: "being removed",
    expired: "ended, renew it to keep it trading",
    removed: "removed"
  }
  return words[agent.status]
}

/**
 * Your agents in a message, each with how it stands; removed ones are left out.
 *
 * **Example** (Two agents)
 *
 * ```ts import.meta.vitest
 * import { chatAgents } from "@bluechip/domain/channels/ChatReplies"
 *
 * chatAgents([{ name: "Tech picker", status: "active", paused: false }, { name: "Dip buyer", status: "active", paused: true }] as never)
 * // => "**Your agents**\n- Tech picker: trading\n- Dip buyer: paused"
 * ```
 *
 * @stability unstable
 * @category replies
 * @since 0.0.0
 */
export const chatAgents = (agents: ReadonlyArray<Pick<Agent, "name" | "status" | "paused">>): string => {
  const shown = agents.filter((agent) => agent.status !== "removed")
  if (shown.length === 0) return "You have no agents yet. Make one in bluechip, or ask me to draft one."
  return ["**Your agents**", ...shown.map((agent) => `- ${escapeMarkdown(agent.name)}: ${agentStanding(agent)}`)]
    .join("\n")
}
