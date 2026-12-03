# Gas

## Who pays gas

Every trade on Base costs a little gas, the network's fee. bluechip pays it for the trades you sign yourself, always.
For your agents' trades it pays up to a monthly budget of sponsored gas that your plan sets, $1 a month on Free,
$5 on Plus and $15 on Pro, and your gas setting says what happens when that budget is spent. You don't need ETH in your account for any of
it.

## Your gas setting

On Your plan (Settings, then See your plan), under Gas, Who pays for gas decides for your agents' trades, including the ones their automations make.
It has three choices:

- Sponsored, then your cash: bluechip pays the gas while this month's budget lasts. After that it comes from your cash
  (USDC). This is where everyone starts.
- Always from your cash: every agent trade pays its own gas from your cash (USDC).
- Sponsored only: bluechip pays the gas. Once this month's budget is spent, agents' trades wait until it resets.

Your plan decides which of them you can pick, and a change applies from the next trade. Paper money offers Sponsored
only, because paying gas in USDC needs Base itself.

## What is always sponsored

Some things never wait on your budget or your setting, and are sponsored even when your month's budget is spent:

- Everything you sign with Face ID: your own trades, an agent's trade you approve, and withdrawals.
- Safety actions: pausing or removing an agent, cancelling a recovery, and changes to your passkeys and recovery key.
- Locking, changing or renewing an agent.

What they cost still counts toward your monthly budget.

## Your monthly budget

The budget counts what everything bluechip sponsors for you really cost, and starts again on the first of the month,
UTC. Your plan shows how much of it you have used and when it starts again.
When most of it is used, the Sponsored gas running low notification tells you, and when it is spent, your setting takes
over for your agents' trades: your cash pays, or they wait.

## Gas from your cash

When your cash pays an agent's gas, it goes through Circle's paymaster in USDC, so your account still needs no ETH.
Circle's paymaster works only on Base, so paper money doesn't offer it. Once a trade fills, Filled through or Filled
across opens how it went to market, with its gas and who paid it: paid by bluechip, or paid from your cash.

## An agent's gas budget

Each agent also carries a gas budget, Gas a day among its rules: the most gas it may spend a day, in ETH, counted at its
highest. bluechip starts it from the trades its preset expects (0.015 ETH for Conservative, 0.038 ETH for Balanced,
0.09 ETH for Active), with room for fee spikes, and you can change it like any rule. It is locked onchain, so even a
leaked agent key couldn't spend more. It is separate from who pays: it caps what an agent's gas can add up to, and your
gas setting decides who pays it.

## When a trade waits for gas

When gas costs more than an agent's gas budget allows, or the agent has used the day's budget, its trade waits instead
of failing, and its card says why. It goes on once gas is cheaper or the next UTC day starts. An agent's trade also
waits when this month's sponsored gas is spent and your setting is Sponsored only, and when the network that sends
trades to Base isn't answering: a banner at the top says so, and only safety actions go out until it is back. Why a
trade waits has them all.
