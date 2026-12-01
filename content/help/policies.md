# Agent rules

## How rules work

Each agent carries rules, locked onchain with your Face ID, and Base checks every trade the agent sends against them.
Before sending a trade, bluechip also tries it as the agent: if a rule would refuse it, the trade is blocked and you
see which rule refused it and why. Some rules every agent has; the others are optional. When you make or edit an
agent, the rules come in three groups: What it trades, Its limits, and Fine-tuning, which holds closed markets, where
it trades, fair price, trades a day and gas a day.

## Stocks

The stocks it may trade (Can trade), and, under Fine-tuning, the stocks it only holds (Holds only): those count with your money, so rules
such as Max in one stock see them, but the agent never trades them. Every agent has at least one stock to trade.

## What it does

Which way it trades: Buy and sell, Buy only, or Sell only. An agent that only buys can never sell what you hold; one
that only sells never spends your cash. An agent that sells comes with a weekly loss limit (below), because a sale
brings cash in, so the cash limits never count it: something has to bound what its sales could give away. To keep a
target mix, pick Buy and sell and the Target mix rule, or start from the Rebalancer template.

## Presets

A new agent from a template starts from a preset: Careful ($50 at once, $200 a day), Balanced ($100 at once, $500 a
day) or Active ($250 at once, $1,000 a day). Some templates spend less, or more, a day. Change any amount and the
preset reads as custom.

## Most a day

The most it may spend on buys in a UTC day, counted onchain from what each trade actually spent. An agent that only
sells has none. Every agent that buys has this limit.

## Most at once

The most it may trade in one go on its own: Up to $100 at once, to start. Anything bigger asks you, and goes once you
approve it with Face ID. It counts buys by what they spend and sales by what they're worth. bluechip also skips trades
under $5. Every agent has this rule.

## Weekly loss limit

The most it may lose to prices over seven days, in dollars: what its fills came to against Chainlink's price. Every
agent that sells, or trades at the best price across exchanges, has one, and it can't be removed while it's needed. A
new agent's starts at what bluechip proposes: 1% of a week of its trading (the larger of its most a day and its most at
once, seven times), at least $1. It follows that proposal as you change the agent's other rules, until you set it
yourself; the rule shows the proposal beside it with a button to use it. It can't be more than a week of the agent's
trading. The allowance frees up gradually as the week ages out.

## Max in one stock

The largest share of your portfolio its trades may put in one stock: 30% to start. Optional.

## Cash reserve

The share of your portfolio its trades always leave in cash: 10% to start. Optional.

## Target mix

The mix of stocks and cash it keeps. It trades only once your portfolio drifts past the trigger (5% to start), sells
only what is over its target and buys only what is under. Only an agent that buys and sells can keep one. A Rebalancer
has it. Optional.

## Stop-loss floor

A price for each stock: it may sell that stock only at or under its floor, so it never sells at a good price. Buys
aren't affected. A Stop-loss guard offers it. Optional.

## Share limits

The most shares of each stock it may move at once and in a UTC day, whatever the price. Leave a stock empty for no
limit; a limit typed only one way holds both ways. Optional.

## Closed markets

Whether it trades while markets are closed, on weekends and holidays, when Chainlink's prices are paused. On to
start: it trades at the last price, held to half its fair price distance. Off, its trades wait for markets to open.

## Where it trades

Best price, across Aerodrome, KyberSwap and 0x, or Aerodrome only. Within Aerodrome, bluechip picks the stock's own pool
or a path through other pools (such as WETH or cbBTC), whichever brings the most. Best price comes with a weekly loss
limit, because an aggregator's route is checked by what arrived rather than hop by hop. A Stock picker and a
Rebalancer start with Best price; a Weekly buyer, a Stop-loss guard and Start from scratch with Aerodrome only. Paper
money trades on Aerodrome only. How a trade is routed is in Trading.

## Fair price

How far from Chainlink's price a trade may fill: 1% to start, half that while markets are closed. Every new agent has
it; you can switch it off under Fine-tuning, which leaves only the weekly loss limit to bound its fills.

## Trades a day

How many trades it may make in a day; no limit to start. Every agent has this rule.

## Gas a day

The most gas it may spend in a day, in ETH, counted at its highest, so a leaked key couldn't spend more. It starts from
the trades its preset expects, with room for fee spikes. Every agent has this rule. Gas explains it, and who pays.

## Set by bluechip

Checks every agent carries, set by bluechip and never shown as settings: each operation it sends must be a trade its
rules allow, through the venues it may use, paying your account and asking a fair minimum out, so it can never send
money out of your account; prices must be fresh, and Base's sequencer up.

## When a trade is blocked

A blocked trade sends nothing and costs nothing. Its card, the agent's activity and the A rule stopped a trade
notification say which rule refused it, in five kinds:

- Over its limits: over the most at once, it asks you; over the most a day, it waits for tomorrow.
- A price check: too far from Chainlink's price, or over the weekly loss limit; it's refused, with the rule in words.
- Prices or markets: a price too old, or markets closed; it waits and tries again.
- Not allowed: another stock, the other direction, or a venue it doesn't use; it's refused.
- The route didn't add up: the trade was stopped and nothing moved. bluechip looks into these.

You can make the same trade from your own account with Face ID, or change the agent's rules.
