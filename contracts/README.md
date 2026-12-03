# contracts

bluechip's onchain side, in Solidity with Foundry (dependencies through Soldeer). Every contract is deployed by CREATE2
at the same address on every chain (`script/config/Contracts.sol`), labelled `v0` until the external audit, then `v1`.

| Contract              | What it does                                                                                                                      |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `TradeGuard`          | An agent's limits, in both of its session's slots: reads each leg, measures what moved, runs its rules                            |
| `AgentConfigs`        | The guard's module at configure time: checks an agent's configuration against its catalog and stores it, content-addressed        |
| `Pricing`             | The guard's module after the calls: the sequencer, cash's price and the quotes an operation's outcome needs                       |
| `Catalogs`            | Publishes a chain's catalog (cash, stocks with their feeds, venues), content-addressed                                            |
| `venues/`             | Adapters reading a leg: `SlipstreamVenue` (Aerodrome pools and paths), `KyberVenue`, `ZeroExVenue`                                |
| `rules/StandardRules` | The rules: most at once, fair price, max in one stock, cash reserve, stop-loss floor, target mix, weekly loss limit, share limits |
| `fees/BpsFee`         | A fee schedule: at most a fixed share of each operation, to one recipient (catalogs list one, or none)                            |
| `RecoveryDelayPolicy` | A recovery key's owner changes wait 48 hours                                                                                      |
| `paper/`              | Paper money's exchange, feeds and tokens on Base Sepolia                                                                          |

`TradeGuard` has no owner and no admin key; everything that varies is a plug-in it reads, pinned by address in what the
account's owner signs. A new release is new addresses: an agent moves to it when its owner signs a change, carrying
the old guard's day and its rules' ledgers over (the larger of each). How it works and how to add a venue, a price source, a stock or a rule:
[AGENTS.md](../AGENTS.md#the-contracts).

```sh
pnpm contracts:test                                    # format check, lints and Foundry's tests
pnpm contracts:build                                   # build, and regenerate packages/chain/src/policies/Deployed.ts
node scripts/bin.ts contracts snapshot                 # gas snapshots (snapshots/)
node scripts/bin.ts contracts status --network sepolia # what is deployed where
node scripts/bin.ts contracts deploy --network sepolia --broadcast   # paper; Base waits on the audit
```

`test/vectors.json` freezes the rules' behaviour and `test/encodings.json` the configurations as they're signed, which
`packages/chain`'s encoders must match.
