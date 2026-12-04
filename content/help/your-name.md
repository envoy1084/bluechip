# Your name

## What your name is

Your name is an ENS name under bchip.eth, such as alice.bchip.eth. It points to your bluechip account's address,
on Base and on Ethereum, so people can send to alice.bchip.eth instead of a long address. Having one is optional:
everything in bluechip works without it.

## Picking a name

After you create your account, bluechip offers Pick your name, with a few suggestions from your display name. You
can type your own, and the field tells you as you type whether it's available. Skip for now leaves it for later: Home
offers Claim your name until you claim one or dismiss it, and in Settings the person button beside your address opens
Your name.

A name is 3 to 63 characters. It follows ENS's own rules for names (ENSIP-15), so capitals become small letters and
look-alike characters aren't allowed; emoji are fine. Names of stocks, companies, crypto projects, well-known people
and anything that reads as bluechip's staff are reserved, so no one can pass as them.

## Your name is public

Anyone can look up your name and see the address it points to, and anything on Base about that address: what it
holds and its transactions. Pick something that isn't your real name if you'd rather people didn't link the two.

## Changing or releasing it

In Settings, Your name (the person button beside your address) lets you change your name once every 30 days, and release it. A name you change from or
release is deleted: it stops pointing to your account straight away, and anyone, you included, can claim it after.
If someone else claims it, money sent to that name reaches them, so tell people your new name.

## Showing it on Base

Showing your name on Base lets wallets and Basescan show your account as your name instead of its address. Claiming
or changing your name always sets it on Base, with the Face ID that Claim or Change asks for. If you release your
name, it stops showing by itself. It isn't offered on paper money yet.

## Your public profile

Your name can have a public page, bluechip.markets/u/ followed by your handle, to share. It's off until you turn it
on in Settings, in Your name, with Public profile. It shows your name and butterfly, how long you've been on
bluechip, a short bio if you write one, and your public agents with whether their rules are checked on chain. Show
what you hold adds each stock's share of your account in whole percents; it's off until you turn it on. Your profile
never shows dollar amounts or your trades, and search engines don't list it. A bio can be up to 160 characters, with
no links and no words that sound like bluechip's staff. Anyone visiting can tap Send money to withdraw to your name
from their own account. When you change your name, your profile moves with it; when you release it, the profile goes
too. Links to profiles show a preview card with your name and butterfly in chats and on social sites.

## Paying by name

When you withdraw, you can type a name instead of an address: a name under bchip.eth, such as bob.bchip.eth, or just
bob, or any other ENS name, such as nick.eth. bluechip looks the name up as you type and shows the address it sends
to, and says when it's a bluechip account. Some names list one address for every network: the field says so, and it
receives on Base. A name that only lists an Ethereum address may not receive on Base, so you must tick that you know
it does before you can send. The review shows the name and the whole address, and the address is what you sign with
Face ID. Deposits and withdrawals show a name instead of an address when Base shows one for it.

## Your agents' names

When your account has a name, each agent gets one of its own under it once you lock its rules: an agent called
Momentum is momentum.alice.bchip.eth, and a second Momentum is momentum-2.alice.bchip.eth. The review says which name
it'll get, and Edit beside it lets you choose another, such as fast-mover.alice.bchip.eth. Its name points to your account, so money sent to it reaches your account. You can change an agent's name any time,
with no wait, with Change on its Identity tab; without a name of your own, claim one in Settings first.

An agent with a name has a public profile at bluechip.markets/agent/momentum.alice, which anyone can open: its
butterfly, whose agent it is, whether it's active, until when its rules are locked, and the check below. It shows no
money, no trades and no rules.

Anyone can check that an agent's name tells the truth about its limits, on Basescan and without trusting bluechip. The
name's records give its account address, its session's permission id, its configuration and its terms:

1. Work out the session's config id: keccak256 of the account address followed by the permission id. This is how
   Smart Sessions names the session on Base.
2. On Basescan, read TradeGuard's configOf with that id, Smart Sessions' address and the account address. It must
   answer the configuration the name gives.
3. Read AgentConfigs' termsOf with that configuration. It must answer the terms the name gives.

When all three match, the page says Checked on chain. When one doesn't, it says Doesn't match the chain, and you
shouldn't rely on that name's records. Two agents with the same terms are limited the same way.
