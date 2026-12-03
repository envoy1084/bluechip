# Security policy

bluechip is live on paper money: its contracts are deployed on Base Sepolia, holding only test tokens worth nothing.
They have had internal reviews but no external audit, and are deployed on Base only after an internal audit.

## Report a vulnerability

Report privately, by email to [security@bluechip.markets](mailto:security@bluechip.markets) or through
[GitHub private vulnerability reporting](https://github.com/envoy1084/bluechip/security/advisories/new). Do not open a
public issue or pull request with exploit details before a fix is available.

Include:

- the affected component (a contract, the server, the web app) and the commit or deployment you tested;
- a minimal reproduction, with the expected and observed behaviour;
- the impact: what an attacker could do, and what they would need first;
- for a contract, the transaction or a Foundry test that shows it, if you have one.

Redact API keys, tokens, credentials and personal data.

## What bluechip promises

- An account is a Kernel smart account whose owners are passkeys on Namera's `WebAuthnValidator`. Only an owner's
  signature sends money out of the account or changes an agent's rules.
- An agent is a session key whose rules are enforced onchain by `TradeGuard`, in both of its session's slots: it reads
  each leg through its venue's adapter against the chain's catalog, then measures what moved and runs the agent's
  rules (`StandardRules`, `contracts/src/rules/`). It has no owner or admin key. The server can't take an agent past
  its rules, and an agent can never send money out of the account.
- A recovery key may only ask for owner changes, and `RecoveryDelayPolicy` makes them wait 48 hours onchain. Only
  Smart Sessions may consume a request, and a request lapses 14 days after it is due.
  bluechip's guard key may only cancel a pending recovery, never start or speed one.
- Agents' keys are sealed at rest. The event log, the audit log and usage are append-only: a trigger refuses updates
  and deletes, and the server's database role (`bluechip_app`) may only insert into them.

## Scope

In scope:

- **Contracts** (`contracts/`): `TradeGuard`, `StandardRules`, `Catalogs`, the venue adapters,
  `RecoveryDelayPolicy`, and how bluechip compiles an agent's configuration and session from them. For example, an agent's session key doing anything outside its rules, a
  recovery that skips or shortens its 48-hour delay, or a trade that escapes the Chainlink price check.
- **The server** (`apps/server`): authentication and sessions, passkey verification, access to another user's data,
  sealed agent keys, the guard key doing more than cancel a recovery, editing the append-only logs, the admin console
  and support access, the Telegram bot and the assistant's tools acting past their risk levels.
- **The web app** (`apps/web`): cross-site scripting, signing something other than what the screen shows, leaking
  session data.

Out of scope: findings that need a compromised device or passkey, denial of service by volume, missing best-practice
headers without a concrete impact, and vulnerabilities solely in a dependency (report those to that project).

Test against your own local stack (`pnpm dev`). Do not access other users' data or disrupt any public site.

## Disclosure

The maintainer investigates privately, keeps you informed, and coordinates the fix and its disclosure with you.
Accepted reports may get a GitHub security advisory and credit, if you want it. There is no bug bounty yet, and this
policy does not promise a response deadline.
