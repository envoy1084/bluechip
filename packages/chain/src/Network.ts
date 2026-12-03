/**
 * Which chain bluechip runs against.
 *
 * @since 0.0.0
 */
import * as Config from "effect/Config"

/**
 * `local` is the devnet (or an Anvil fork) copying Base mainnet (same chain id and contracts, fake money); `sepolia`
 * is paper money on Base Sepolia (bluechip's own test USDC, stocks, feeds and exchange); `base` is Base mainnet.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type Network = "local" | "sepolia" | "base"

/**
 * Every {@link Network}.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const networks: ReadonlyArray<Network> = ["local", "sepolia", "base"]

/**
 * `NETWORK` from the environment: `local` by default, except in production (`NODE_ENV=production`), where it must be
 * set, so a deployment missing it never runs as the local chain (with its dev endpoints).
 *
 * @stability unstable
 * @category config
 * @since 0.0.0
 */
export const NetworkConfig: Config.Config<Network> = Config.String("NODE_ENV").pipe(
  Config.withDefault("development"),
  Config.flatMap((env) => {
    const network = Config.Literals(networks, "NETWORK")
    return env === "production" ? network : network.pipe(Config.withDefault("local" as const))
  })
)
