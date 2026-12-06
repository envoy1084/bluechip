# Trading

## What you hold

The stocks on bluechip are Coinbase's tokenized stocks on Base. Each is priced by Chainlink's feed for it, and traded
against USDC on the Aerodrome exchange. Your cash is USDC. The Stocks page lists every stock bluechip trades.

## Trading yourself

Open a stock, choose Buy or Sell, and type an amount in dollars or shares; the smallest trade is $1. The quote shows
what you pay or sell, about what you get, the fair price check, and the least you get after 0.5% slippage. You sign the
trade with Face ID. A trade that would fill for less than that least fails, and nothing is traded. In Chat, the
assistant can prepare a trade for you to sign the same way.

## How a trade is routed

When a trade is sent, bluechip picks the way to fill it that brings the most after gas. Your own trades may use every
venue; an agent's use only the ones its rules allow. A trade goes:

- Straight through the stock's Aerodrome pool, from cash to the stock or back.
- Along an Aerodrome path, through other pools of the same exchange such as WETH or cbBTC, when that brings more.
- Split across two venues, when together they bring more than either alone. A large trade in a shallow pool is the
  usual case.
- Through KyberSwap, an aggregator that looks across exchanges for the best price.

The stock's own pool is the simple choice: it is sent when it is within 0.01% of the best, however many other routes
were looked at. Every route is priced with its gas, whoever pays it. An aggregator's route is checked before it is
sent, and one that doesn't give a price in time, or that isn't allowed, is left out.

## Seeing a trade's route

Once a trade fills, it says how it went to market: Filled through one venue, or Filled across several. Tap it to see
each venue's share, what arrived, the gas and who paid it, and why that route was chosen. An agent's trades show it in
its History, and every filled trade shows it when you open it in Activity.

## Where an agent trades

An agent trades only where its rules say, under Where it trades: Best price (Aerodrome and KyberSwap) or Aerodrome
only, as its template set it or you picked. Best price comes with a weekly loss limit, because an aggregator's route is
checked by what arrived. Agent rules explains each of them.

## The fair price check

Every trade is checked against Chainlink's price for the stock. When a trade of yours would fill more than 1% worse
than it (0.5% while prices are paused), the quote shows the gap in red before you sign; it still goes if you sign. An
agent's trades stay within its fair price rule, which Base enforces. When the stock market and
Chainlink are more than 1% apart, the quote warns you: Prices disagree.

## Prices on weekends and holidays

Prices move from Sunday evening to Friday evening, New York time. On weekends and market holidays Chainlink's prices are
paused at the last price, the pools may move meanwhile, and the stock page says Prices are paused. Your trades are held
to the tighter check, and agents that don't trade while markets are closed wait until they open.

## What a trade costs

You pay the exchange's fee, any slippage (the price moving against a larger order) and bluechip's fee, a share of the
trade at your plan's rate: 0.30% on Free. A filled trade's details in Activity show what the fee took, and Fees and plans
explains how it is taken. Gas for the trades you sign is paid by bluechip. An agent's is paid by bluechip within your monthly budget and then
as your gas setting says; Gas explains it. The costs
are in your activity, under You paid and You got, with the fair price check it passed.

## When a trade waits or is stopped

A trade can wait for prices, cash, gas or Base, and your plan or a rule can stop one. Why a trade waits explains each.
