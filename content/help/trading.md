# Trading

## What you hold

The stocks on bluechip are Coinbase's tokenized stocks on Base. Each is priced by Chainlink's feed for it, and traded
against USDC on the Aerodrome exchange. Your cash is USDC. The Stocks page lists every stock bluechip trades.

## Trading yourself

Open a stock, choose Buy or Sell, and type an amount in dollars or shares; the smallest trade is $1. The quote shows
what you get at least, how the trade is routed and its gas, and you sign the trade with Face ID. A trade that would fill
for less than the quote fails, and nothing is traded. In Chat, the assistant can prepare a trade for you to sign the same
way.

## How a trade is routed

bluechip looks for the way to fill a trade that brings the most after gas, and shows it before you sign. A trade goes:

- Straight through the exchange's pool, from cash to the stock or back.
- Through other pools of the same exchange, such as WETH, when that brings more.
- Split across venues, when two venues together bring more than either alone. A large trade in a shallow pool is the
  usual case.
- Through an aggregator, KyberSwap or 0x, which look across exchanges for the best price.

The exchange's own pool is the simple choice: it is sent when it is within 0.01% of the best, however many other
routes were looked at. Every route is priced with its gas, whoever pays it. An aggregator's route is checked before it
is sent, and one that doesn't give a price in time, or that isn't allowed, is left out. The route a trade took shows in
its activity, with each venue's share.

## Where an agent trades

An agent trades only where its rules say: the exchange's pool and paths through other pools to start, and KyberSwap or 0x
if you add them. An aggregator needs the Fair price, Weekly slippage and Trade size rules, because they bound what a
route can lose. Agent rules explains each of them.

## The fair price check

Every trade is checked against Chainlink's price for the stock. bluechip refuses a trade that would fill more than 1%
worse than it, 0.5% while prices are paused, and any trade while Chainlink's price is too old. When the stock market and
Chainlink are more than 1% apart, the quote warns you: Prices disagree.

## Prices on weekends and holidays

Prices move from Sunday evening to Friday evening, New York time. On weekends and market holidays Chainlink's prices are
paused at the last price, the pools may move meanwhile, and the stock page says Prices are paused. Your trades are held
to the tighter check, and agents whose Fair price rule doesn't trade on paused prices wait until they move again.

## What a trade costs

You pay the exchange's fee and any slippage, the price moving against a larger order. bluechip charges no fee of its
own. Gas for the trades you sign is paid by bluechip. An agent's is paid by bluechip within your monthly budget and then
as your gas setting says; Gas explains it. The costs
are in your activity, under You paid and You got, with the fair price check it passed.

## When a trade waits or is stopped

A trade can wait for prices, cash, gas or Base, and your plan or a rule can stop one. Why a trade waits explains each.
