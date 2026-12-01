# @bluechip/devnet

A local Base for tests. Each Vitest worker gets its own Anvil (Base's `base:Denim` hardfork, chain id 8453) and Alto
(safe mode, so ERC-7562 is enforced), started from `state/devnet.state.gz`, which holds, at their real addresses:

- EntryPoint 0.7, Kernel 3.3 (with ZeroDev's staked FactoryStaker), Namera's contracts and Multicall3;
- USDC, WETH and cbBTC, Circle's paymaster and Base's L1 fee oracle;
- the 13 Coinbase stocks as real B20 tokens, with Base's multipliers;
- Aerodrome Slipstream (factory, router, quoter) and every pool the deployment lists, seeded with about $50,000 a
  side at the feed's price;
- stand-ins for KyberSwap and 0x over the devnet's pools (`Aggregators`);
- bluechip's contracts (`Catalogs`, `TradeGuard`, `StandardRules`, the venue adapters, `RecoveryDelayPolicy`) and Base's catalog, published;
- Chainlink feeds replaced by mocks a test sets (`contracts/src/MockFeed.sol`).

Its clock is kept at the real one (`Clock.keep`): on Base's hardfork Anvil dates each block 200 ms after the last.

## Use

```ts
// vitest.config.ts: test: { globalSetup: ["test/setup/devnet.ts"] }
// test/setup/devnet.ts
import { globalSetup } from "@bluechip/devnet/globalSetup"
export default globalSetup()

// a test file
import * as DevnetTest from "@bluechip/devnet/DevnetTest"
layer(DevnetTest.layer)("…", (it) => {/* Devnet, ChainClient, ChainDeployment, DevChain and TestAgents */})
```

- `Devnet` sets feeds (`setPrice(token, price, { ageSeconds })`), funds and drains accounts (`fund`, `sendOut`), moves
  pools and their depth (`movePool`, `alignPools`, `setPoolDepth`) and simulates calls at a later block time
  (`simulateAt`).
- `TestAgents` gives agents with locked v1 sessions that send on their lanes through Alto; `Passkeys` gives software
  passkeys.
- A test that needs time to pass runs on a devnet of its own (`DevnetTest.layerIsolated`), whose clocks move ahead
  (`DevnetClock`). Never move the shared devnet's clock: every file on the worker would see it.

## Rebuilding the state

`pnpm devnet:capture` forks Base at `BASE_FORK_BLOCK` through `BASE_FORK_RPC_URL` (root `.env.local`), records what
bluechip's calls read with a `prestateTracer`, builds the bare chain and writes the state. Rebuild it when bluechip
starts using another protocol's contract or a policy's bytecode changes; a new contract of bluechip's alone needs only
`pnpm devnet:deploy`, which adds what's missing to the captured state. `pnpm test:fork` checks that the facts it copies
still hold on Base.
