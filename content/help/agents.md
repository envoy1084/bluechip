# Agents

## What an agent is

An agent trades for you within rules you lock onchain. It is a key on your bluechip account that carries rules: the
stocks it may trade, where it may trade them, how much it may spend, how large a trade it makes on its own and more.
Base checks every trade it sends against those rules, so nothing bluechip runs can make it go past them. An agent can
never send money out of your account or change its own rules.

## Starting from a template

New agent has three steps: Start, Rules and Review. Start asks What should your agent do? and offers four templates:
Stock picker buys and sells a few stocks you pick, Weekly buyer buys them on a schedule, Rebalancer keeps your target
mix, and Stop-loss guard only sells, to protect what you hold. Start from scratch begins with only the rules every
agent has. Templates you saved with Save as template are offered there too.

## Setting its rules

The Rules step goes one decision at a time. What it trades picks its stocks. Its
limits sets what it does (buy and sell, buy only or sell only) and the most it spends a day, and, from a built-in
template, Start from a preset fills the amounts in one tap: Careful, Balanced or Active. Its other limits follow: Most
at once, the weekly loss limit, Max in one stock, Cash reserve, Share limits. Fine-tuning, folded away because most
people leave it, holds closed markets, stocks it only holds, where it trades, the fair price check, trades a day and gas a day. Rules marked
Every agent has this rule stay; the others can be turned on or off.

## Locking it with Face ID

Review shows its rules at a glance, what it can do and what it can never do, and asks for its name. Lock these rules
with Face ID signs them onchain with your passkey, and Base takes a couple of seconds. A lock lasts 90 days: bluechip
tells you seven days and one day before it ends, and renewing keeps it trading for another 90 days, with the same rules.
Changing its rules or renewing it doesn't start its day again: what it spent today still counts against its daily
budget. An agent whose lock ended trades no more until you renew it, and its automations are paused; resume them after
you renew it.

## Pausing, changing and removing

Pause stops an agent at once, and Pause all agents, in the sidebar and under Danger zone in Settings, stops every one.
A paused agent sends nothing, its trades that weren't sent yet are cancelled, and nothing is sold; Resume starts it
again. Edit rules and Remove agent take your Face ID, because they change what is locked onchain. A removed agent can
never trade again and its automations are deleted with it; your stocks and cash stay in your account, and its history
stays. Remove all agents, under Danger zone, removes every agent with one Face ID.

## The agent's page

Each agent's page has tabs. Overview shows its rules and, while it can trade, Trade with this agent; its rules decide
before anything is sent. Automations lists the automations that trade through it. Results shows what it made or lost
since it started, what it moved and what that cost. Usage shows how much of each limit it has used today, read from
Base. History lists everything it did and why: each trade once, with what its rules decided and, once filled, the
route it took, its automations' runs and each change to its rules.

## Making an agent public

An agent with a name is public until you turn it off: on its Identity tab, Public shows whether it is. Its
public profile, at bluechip.markets/agent/momentum.alice, then shows its rules in words, including how much it may
spend a day, and whether they're checked on chain: bluechip publishes its rules only when they hash to the terms Base
holds for its session. The profile never shows your balance or the agent's trades. Turn Public off and its rules
come off the profile; copies already made stay as they are. An agent without a name can't be public: give it a name
first.

## Copying an agent

Any public bluechip agent can be copied: press Copy this agent on its profile, or type its name under Copy a public
agent when you start a new agent. Signed out, you sign in or create your account first, then come back to the copy.
bluechip checks its rules on chain before you see them, so a copy only ever starts from the rules Base enforces for
the original. It then fits them to your account: a trading venue not offered here is left out, and an agent on an
older rules engine is copied onto the latest one with the same rules. The review names the agent it copies, says each
change, and calls your copy "Momentum (copy)", which you can rename. Your copy is your own agent with your own lock
and Face ID; nothing ties it to the original on chain, and later changes to the original don't reach it.

## Listing an agent in the agent directory

The agent directory is ERC-8004, an open directory of AI agents on chain, which other apps and agents read to find one
and check it. Listing your agent there is a choice, off until you pick it: under Agent directory on a public agent's
Identity tab, List it takes one Face ID, or tick List it in the agent directory when you lock a new agent and it's listed in
the same lock. Its listing points to a
registration file with its name, its butterfly and the same public facts as its profile: its account, its session
key, its guard, its rules engine and its terms. Nothing about your money or its trades.

Its name then carries ENSIP-25's record for the listing, so the name and the listing each point to the other and
anyone can tell they belong together: its profile shows Agent #42, with Vouched for by its name, links to
its token on Basescan and its registration file, and the feedback others have left for it. A listing can't be removed
from the directory. When the agent is made private, removed or runs out, its listing is marked inactive.
