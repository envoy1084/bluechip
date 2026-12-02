// The trade threads. "An agent's trades, every state": one trade at a time from just asked to filled or failed, the
// ways it needs you or ends without moving money, and every reason one waits. "Your own trades": one for your Face ID,
// one whose request ran out, several stocks in one signature, your first trade, and plans that sell and buy at once,
// on their way, filled and partly failed.
import type { Card } from "@bluechip/domain/assistant/Card"
import type { WaitReason } from "@bluechip/domain/intents/Intent"
import { agentFor } from "../../cards.ts"
import { approvalCard, tradeCard, type TradeOutcome } from "../../cards/tradeCards.ts"
import { say, shows, type ThreadContext, type Turn } from "../../rounds.ts"

const WAITS: ReadonlyArray<readonly [WaitReason, string, string]> = [
  ["pricesPaused", "Buy $30 of Apple tonight", "The market is closed, so it waits for prices."],
  ["pricesStale", "And $30 of Alphabet", "Chainlink's price is too old to trade on, so it waits for a fresh one."],
  ["noGas", "Buy $25 of Amazon", "Your account needs a little ETH for gas first."],
  ["gasPrice", "Buy $25 of Microsoft", "Gas costs more right now than its gas budget allows, so it waits."],
  ["gasSpent", "Another $25 of Microsoft", "It has used today's gas budget, so it tries again tomorrow."],
  ["dayEnding", "Buy $20 of Apple at midnight", "Trades don't go out in the last minute of the UTC day."],
  ["unavailable", "Buy $20 of Nvidia", "Base isn't answering right now, so it tries again shortly."],
  ["cash", "Buy $80 of Amazon too", "The cash it needs is reserved for the Apple trade, so it waits."],
  [
    "sponsoredGas",
    "Buy $20 of Tesla",
    "This month's sponsored gas is spent, and your gas setting doesn't pay from your cash."
  ]
]

export const agentTrades = ({ mint, conversation }: ThreadContext): ReadonlyArray<Turn> => {
  const agent = agentFor(mint, mint.cast.agents.find((candidate) => candidate.template === "stockPicker") ?? null)
  const trade = (outcome: TradeOutcome, you: string, after: string, options: Parameters<typeof tradeCard>[3] = {}) => ({
    you,
    rounds: [
      [shows(
        mint,
        "proposeTrades",
        { agentId: agent.id, reason: you },
        tradeCard(mint, agent, outcome, { hoursAgo: conversation.hoursAgo, ...options })
      )],
      [say(after)]
    ]
  })

  return [
    trade("proposed", `Buy $50 of Nvidia through ${agent.name}`, "Asked. It's checked against its rules next."),
    trade("deciding", "And $40 of Apple", "Checking it against its rules now.", { symbol: "AAPL", dollars: 40 }),
    trade("sending", "And $30 of Microsoft", "Within its rules, so it's on its way.", { symbol: "MSFT", dollars: 30 }),
    trade("confirming", "Is it done?", "Confirming on Base, usually a few seconds.", { symbol: "MSFT", dollars: 30 }),
    trade("sent", "Buy $50 of Nvidia", "Filled, within its rules."),
    trade("sent", "Sell 1.5 Nvidia shares", "Sold, within its rules.", { sellShares: 1.5 }),
    trade("sent", "Move 2 Nvidia shares into Microsoft", "Switched in one trade, within its rules.", {
      switchShares: { count: 2, to: "MSFT" }
    }),
    trade(
      "failed",
      "Sell 2 Microsoft shares",
      "Base turned this one down, so nothing moved. Trying again usually works.",
      { symbol: "MSFT", sellShares: 2 }
    ),
    trade(
      "asking",
      "Buy $400 more Nvidia",
      `That's over what ${agent.name} may trade at once, so it waits for your approval.`
    ),
    trade("approved", "I said yes to that one", "Approved: it's ready to sign with Face ID.", { dollars: 300 }),
    trade("declined", "Skip the next big one", "Declined, so nothing was sent.", { dollars: 350 }),
    trade("expired", "What happened to yesterday's?", "It waited a day without an answer, so it ran out.", {
      dollars: 280
    }),
    trade("cancelled", "Cancel the Apple one", "Cancelled before it went out.", { symbol: "AAPL", dollars: 30 }),
    trade("blocked", "Buy $100 of Microsoft", "Its Max in one stock rule refused it.", {
      symbol: "MSFT",
      dollars: 100
    }),
    trade("limited", "Buy $30 of Apple again", "Your plan's agent trades for today are used up.", {
      symbol: "AAPL",
      dollars: 30
    }),
    trade("switched", "Buy $30 of Microsoft", "bluechip has paused trading for now, so nothing was sent.", {
      symbol: "MSFT",
      dollars: 30
    }),
    ...WAITS.map(([waitReason, you, after]) => trade("waiting", you, after, { dollars: 30, waitReason }))
  ]
}

export const yourTrades = ({ mint, conversation }: ThreadContext): ReadonlyArray<Turn> => {
  const agent = agentFor(mint, null)
  const at = conversation.hoursAgo
  const plan = (
    id: string,
    legs: ReadonlyArray<readonly [TradeOutcome, Parameters<typeof tradeCard>[3]]>
  ): Array<Card> =>
    legs.map(([outcome, options]) =>
      tradeCard(mint, agent, outcome, { yours: true, hoursAgo: at, batch: { id, wave: 0 }, ...options })
    )
  const approval = (you: string, lead: string, options: Parameters<typeof approvalCard>[1]): Turn => ({
    you,
    rounds: [[say(lead), shows(mint, "proposeTrades", { agentId: null }, approvalCard(mint, options))]]
  })
  const sent = (you: string, lead: string, cards: ReadonlyArray<Card>): Turn => ({
    you,
    rounds: [[say(lead), shows(mint, "proposeTrades", { agentId: null }, cards)]]
  })

  return [
    approval("Buy $60 of Apple for me", "Here it is, for your Face ID. Nothing happens until you approve it.", {
      symbol: "AAPL",
      dollars: 60,
      expired: false
    }),
    sent("Approved", "Bought, and it's in your portfolio.", [tradeCard(mint, agent, "sent", { yours: true })]),
    approval("And the one from this morning?", "Its request ran out. Approving prepares it again with a fresh quote.", {
      symbol: "NVDA",
      dollars: 45,
      expired: true
    }),
    approval(
      "Buy $25 each of Apple, Amazon and Alphabet at the weekend",
      "One Face ID sends all three. The market is closed, so they trade at the pools' prices.",
      { symbol: "AAPL", dollars: 25, expired: false, together: ["AMZN", "GOOGL"], pricesPaused: true }
    ),
    approval("My very first trade", "Your first trade also sets up your account, in the same Face ID.", {
      symbol: "AAPL",
      dollars: 20,
      expired: false,
      setsUpAccount: true
    }),
    sent(
      "Sell 1 Tesla share and buy Apple with it",
      "Sells first, then the buy, in one transaction. On their way now.",
      plan("swap-1", [["confirming", { symbol: "TSLA", sellShares: 1 }], ["confirming", {
        symbol: "AAPL",
        dollars: 340
      }]])
    ),
    sent(
      "Did both go through?",
      "Both filled.",
      plan("swap-1", [["sent", { symbol: "TSLA", sellShares: 1 }], ["sent", { symbol: "AAPL", dollars: 340 }]])
    ),
    sent(
      "Sell half my Microsoft and buy Nvidia and Amazon",
      "The sale and the Nvidia buy filled; Base turned the Amazon buy down, so its cash stayed put.",
      plan("swap-2", [
        ["sent", { symbol: "MSFT", sellShares: 0.5 }],
        ["sent", { symbol: "NVDA", dollars: 120 }],
        ["failed", { symbol: "AMZN", dollars: 120 }]
      ])
    )
  ]
}
