# Audit brief: bluechip v0

What the internal audit reviews before paper money moves to these contracts, and the external audit before Base. Labels
are `v0` until the external audit, then `v1`. How each piece works is in [AGENTS.md](../AGENTS.md#the-contracts).

## Scope

About 3,800 lines of Solidity 0.8.38 (via IR), every contract deployed by CREATE2 at one address on every chain:

| Area           | Files                                                                                                                    |
| -------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Core           | `src/core/TradeGuard.sol`, `AgentConfigs.sol`, `Pricing.sol`, `Catalogs.sol`                                             |
| Core libraries | `src/core/libraries/`: `AgentConfig`, `Catalog`, `Legs`, `Moves`, `Value`, `Calls`, `Allowances`, `CashLedger`, the rest |
| Rules          | `src/rules/StandardRules.sol`, `src/rules/standard/*`                                                                    |
| Venues         | `src/venues/SlipstreamVenue.sol`, `KyberVenue.sol`, `ZeroExVenue.sol`, `src/venues/calls/*`                              |
| Fees           | `src/fees/BpsFee.sol`                                                                                                    |
| Recovery       | `src/recovery/RecoveryDelayPolicy.sol`                                                                                   |
| Deploy         | `script/Deploy.s.sol`, `script/PublishCatalog.s.sol`, `script/config/Contracts.sol`                                      |

Out of scope: `src/paper/` (test money on Base Sepolia), Namera's Smart Sessions, `SessionHook` and Kernel (audited
upstream), the TypeScript that builds operations (it is untrusted by design: the guard judges what it sends).

## Trust model

- **The agent's key is hostile.** It signs any operation its session allows; the guard must hold the agent to its
  configuration whatever the calldata, venue answers or ordering.
- **The owner is trusted** for what they sign: the catalog an agent uses, its configuration, the carry of a move. The
  server compiles those, so a wrong one is a server bug the owner signed, never something the agent can choose.
- **Plug-ins are pinned by address** in what the owner signs and immutable. The core holds its invariants whatever a
  venue adapter, rule set, fee schedule or price source answers; a hostile carry source can only make an agent
  stricter.
- **No owner or admin key** anywhere in the core. `RecoveryDelayPolicy` enforces the 48-hour wait onchain; bluechip's
  guard key may only cancel a recovery.
- **Feeds**: Chainlink and the sequencer feed are trusted for their price and update time; staleness, market hours and
  the sequencer's grace are the guard's to judge.

## Module boundaries

- `TradeGuard` runs in both of a session's slots: Smart Sessions' `checkUserOpPolicy` (validation) and `SessionHook`'s
  `preCheck`/`postCheck` (execution). Validation requires the session's own execution slot, under `SessionHook`'s
  address fixed in the constructor, to hold the same configuration.
- `AgentConfigs` is called only at configure time; `Pricing` only after the calls, by `STATICCALL`. Neither can be
  swapped without a new guard.
- The core never imports a plug-in; plug-ins are reached through `src/interfaces/` and must answer ERC-165.
- Size budget: 22,528 bytes each (`test/unit/script/Sizes.t.sol`).

## Tests

| Tier        | Where                                      | What                                                                                       |
| ----------- | ------------------------------------------ | ------------------------------------------------------------------------------------------ |
| Unit        | `test/unit/`                               | Every library, module, rule, venue and the deploy config                                   |
| Integration | `test/integration/`                        | Kernel with Smart Sessions and `SessionHook` around the guard; paper trades                |
| Invariant   | `test/invariant/`                          | Daily cash, slippage ledger, no allowance left, fees within their maximum                  |
| Fork        | `test/fork/` (`contracts test --fork`)     | Real Base routes through Aerodrome, Kyber and 0x at a pinned block                         |
| Gas         | `test/gas/`, `snapshots/`                  | Each operation's cost, recorded                                                            |
| Fixtures    | `test/vectors.json`, `test/encodings.json` | The rules' behaviour and the configurations as signed, which the TypeScript encoders match |

Moving an agent between releases with its ledgers carried is also tested end to end on the devnet, through real
Kernel, Smart Sessions and Alto (`apps/server/test/e2e/AgentUpgrades.test.ts`, `AgentsUpgradeAll.test.ts`).

## Known leads (two internal AI passes, 2026-12-03)

Fixed after the passes: carried ledgers capped at 128 bits; the per-session check of the execution slot; fees charged
to the day; an opaque venue refused beside a tradable unpriced asset; slippage windows of an hour or more; cash's price
judged as an asset's, also when only a fee moved it; prices dated in the future refused; `SessionHook` pinned; approvals
read by their selector. Left by design, for review:

- Rules judge a trade with the fee added back, so a cash reserve can sit below its floor by up to the fee (at most 1%).
- The fee is read from its call, not measured: the cash token must revert on a failed transfer (USDC does).
- An opaque route could post a price report mid-operation once a pull oracle is listed (none is).
- An operation's loss is its net change in value: one leg's gain at a lagging price can offset another's loss.
- Validation without a stated time skips the daily cash check; execution still refuses it (the bundle's gas only).
- One wei of a listed asset with a dead feed blocks a portfolio-scope agent until the owner moves it.
- An owner disabling `SessionHook` for a session, or re-enabling the same permission, isn't checked live.
