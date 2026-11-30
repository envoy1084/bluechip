/**
 * The pools on the bare chain: every pool the deployment lists, created on Slipstream's factory at its tokens' feed
 * prices (so at its address on Base, which the factory derives from its tokens and spacing) and seeded through the
 * devnet's seeder, which keeps every token on hand to reseed them later.
 *
 * @since 0.0.0
 */
import type { Deployment } from "@bluechip/chain/Deployment"
import { tokenOf } from "@bluechip/chain/market/Calls"
import type { RouteToken } from "@bluechip/domain/trading/Route"
import * as Effect from "effect/Effect"
import { decodeFunctionResult, encodeFunctionData, type Hex, isAddressEqual, parseAbi } from "viem"
import type { Anvil } from "../Anvil.ts"
import { DevnetError } from "../DevnetError.ts"
import { POOL_DEPTH_USDC, POOL_SEEDER, poolsOf, setPoolDepth, sqrtPriceAt } from "../Pools.ts"

const factoryAbi = parseAbi([
  "function createPool(address tokenA, address tokenB, int24 tickSpacing, uint160 sqrtPriceX96) returns (address)",
  "function getPool(address tokenA, address tokenB, int24 tickSpacing) view returns (address)"
])

/**
 * Creates and seeds every pool `deployment` lists on `bare`, with `poolSeeder`'s code as the seeder, and checks each
 * landed at its address on Base.
 *
 * @stability unstable
 * @category capture
 * @since 0.0.0
 */
export const installPools = Effect.fnUntraced(
  function*(bare: Anvil["Service"], deployment: Deployment, poolSeeder: Hex, log: (message: string) => void) {
    yield* bare.setCode(POOL_SEEDER, poolSeeder)
    const factory = deployment.exchange.factory

    for (const pool of poolsOf(deployment)) {
      const name = pool.tokens.join("/")
      const [token0, token1] = pool.tokens.map((token: RouteToken) => tokenOf(deployment, token))
      yield* bare.send(`creating the ${name} pool`, {
        to: factory,
        data: encodeFunctionData({
          abi: factoryAbi,
          functionName: "createPool",
          args: [token0!, token1!, pool.tickSpacing, yield* sqrtPriceAt(bare, deployment, pool)]
        })
      })

      const created = decodeFunctionResult({
        abi: factoryAbi,
        functionName: "getPool",
        data: yield* bare.call({
          to: factory,
          data: encodeFunctionData({
            abi: factoryAbi,
            functionName: "getPool",
            args: [token0!, token1!, pool.tickSpacing]
          })
        })
      })
      if (!isAddressEqual(created, pool.address)) {
        return yield* new DevnetError({
          operation: `creating the ${name} pool`,
          cause: `it landed at ${created}, not at ${pool.address} as on Base`
        })
      }

      yield* setPoolDepth(bare, deployment, pool, POOL_DEPTH_USDC)
      log(`  ${name} at ${pool.address}`)
    }
  }
)
