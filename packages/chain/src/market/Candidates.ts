/**
 * The exchange's routes between two tokens that the route planner quotes: the single pool, and paths of two or three
 * hops through USDC, WETH and cbBTC where the deployment lists every pool along them. Aggregators find their own.
 *
 * @since 0.0.0
 */
import type { Venue } from "@bluechip/domain/policies/Venues"
import type { RouteToken } from "@bluechip/domain/trading/Route"
import type { Deployment } from "../Deployment.ts"
import { poolBetween } from "./Calls.ts"
import type { RouteShape } from "./Gas.ts"

/**
 * A route through the exchange's pools: `single` for one pool, `paths` for two or three hops.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface PoolRoute {
  readonly venue: "single" | "paths"
  readonly path: ReadonlyArray<RouteToken>
}

const HOPS: ReadonlyArray<RouteToken> = ["USDC", "WETH", "cbBTC"]

/**
 * Every route through the exchange's pools from `tokenIn` to `tokenOut` that `venues` allow: the single pool first,
 * then two-hop paths, then three-hop paths, each in the order of `USDC`, `WETH`, `cbBTC`.
 *
 * **Example** (A buy of NVDA, which also trades against WETH)
 *
 * ```ts import.meta.vitest
 * import { baseDeployment } from "@bluechip/chain/deployments/Base"
 * import { poolRoutes } from "@bluechip/chain/market/Candidates"
 *
 * poolRoutes(baseDeployment, "USDC", "NVDA", ["single", "paths"]).map((route) => route.path)
 * // => [["USDC", "NVDA"], ["USDC", "WETH", "NVDA"]]
 * ```
 *
 * @stability unstable
 * @category routes
 * @since 0.0.0
 */
export const poolRoutes = (
  deployment: Deployment,
  tokenIn: RouteToken,
  tokenOut: RouteToken,
  venues: ReadonlyArray<Venue>
): ReadonlyArray<PoolRoute> => {
  const connected = (path: ReadonlyArray<RouteToken>) =>
    path.every((token, index) => index === 0 || poolBetween(deployment, path[index - 1]!, token) !== null)
  const middles = HOPS.filter((hop) => hop !== tokenIn && hop !== tokenOut)

  const routes: Array<PoolRoute> = []
  if (venues.includes("single") && connected([tokenIn, tokenOut])) {
    routes.push({ venue: "single", path: [tokenIn, tokenOut] })
  }
  if (!venues.includes("paths")) return routes

  for (const hop of middles) {
    if (connected([tokenIn, hop, tokenOut])) routes.push({ venue: "paths", path: [tokenIn, hop, tokenOut] })
  }
  for (const first of middles) {
    for (const second of middles) {
      const path = [tokenIn, first, second, tokenOut]
      if (first !== second && connected(path)) routes.push({ venue: "paths", path })
    }
  }
  return routes
}

/**
 * A route leg's shape, for its gas: one pool, a switch between two stocks through USDC, any other path, or an
 * aggregator.
 *
 * @stability unstable
 * @category routes
 * @since 0.0.0
 */
export const shapeOf = (leg: { readonly venue: Venue; readonly path: ReadonlyArray<RouteToken> }): RouteShape => {
  if (leg.venue === "kyber" || leg.venue === "zeroEx") return leg.venue
  if (leg.path.length === 2) return "single"
  const [first, middle, last] = leg.path
  return leg.path.length === 3 && middle === "USDC" && first !== "USDC" && last !== "USDC" ? "switch" : "path"
}
