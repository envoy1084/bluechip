# Agent rules

## How rules work

Each agent carries rules, locked onchain with your Face ID, and Base checks every trade the agent sends against them.
Before sending a trade, bluechip also tries it as the agent: if a rule would refuse it, the trade is blocked and you
see which rule refused it and why. Some rules every agent has; the others are optional. When you make or edit an
agent, the rules come in three groups: What it trades, Its limits, and Fine-tuning, which holds where it trades, fair
price, weekly slippage, trades a day and gas a day.

## Stocks and direction

The stocks it may trade, which way, and how much it may spend a day. It may buy and sell, only buy, only sell, or only
trade back toward your target mix. Every agent has this rule; its daily budget starts at $250.

## Where it trades

The venues it may trade through: Aerodrome pool (the stock's own pool on Aerodrome), Aerodrome path (multi-hop, through
other Aerodrome pools such as WETH or cbBTC), KyberSwap and 0x. Each template picks its own: a Stock picker starts with
all four, a Rebalancer with both Aerodrome venues and KyberSwap, and a Weekly buyer or Stop-loss guard with both
Aerodrome venues. Start from scratch begins with both Aerodrome venues. At least one stays picked. An aggregator,
KyberSwap or 0x, also needs the Fair price, Weekly slippage and Trade size rules, since they bound what a route can
lose; picking one adds any of them the agent lacks. Every agent has this rule. How a trade is routed is in Trading.

## Trade size

The largest trade it makes on its own (Ask you above, $100 to start) and its smallest trade ($5). A trade over the
largest waits for your approval with Face ID. Every agent has this rule.

## Fair price

How far from Chainlink's price a trade may fill (1% to start), and whether it trades while prices are paused on weekends
and holidays, when it is held to half that distance. Every agent has this rule.

## Trades a day

How many trades it may make in a day; no limit to start. Every agent has this rule.

## Max in one stock

The largest share of your portfolio its trades may put in one stock: 30% to start. Optional.

## Cash reserve

The share of your portfolio its trades always leave in cash: 10% to start. Optional.

## Target mix

The mix of stocks and cash it keeps. It trades only once your portfolio drifts past the trigger (5% to start), sells
only what is over its target and buys only what is under. A Rebalancer has it. Optional.

## Stop-loss floor

A price for each stock: it may sell that stock only at or under its floor, so it never sells at a good price. Buys
aren't affected. A Stop-loss guard offers it. Optional.

## Weekly slippage

The most it may lose to prices over seven days, in dollars. A new agent's starts at what bluechip proposes: 1% of a week
of its trading (the larger of its daily budget and its largest trade, seven times), at least $1. It follows that
proposal as you change the agent's other rules, until you set it yourself. Added later to an agent that didn't have it,
it starts at $15, and the rule shows the proposal beside it with a button to use it instead. It can't be more than a
week of the agent's trading. The allowance frees up gradually as the week ages out. Optional.

## Gas a day

The most gas it may spend in a day, in ETH, counted at its highest, so a leaked key couldn't spend more. It starts from
the trades its preset expects, with room for fee spikes. Every agent has this rule. Gas explains it, and who pays.

## Set by bluechip

One rule every agent carries, set by bluechip and never shown as a setting: the check that each operation it sends is a
trade its other rules allow, so it can never send money out of your account.

## When a trade is blocked

A blocked trade sends nothing and costs nothing. Its card, the agent's activity and the A rule stopped a trade
notification say which rule refused it. You can make the same trade from your own account with Face ID, or change the
agent's rules.
