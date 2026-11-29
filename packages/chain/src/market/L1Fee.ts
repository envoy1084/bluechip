/**
 * What Base charges for an operation's data on L1, from its `GasPriceOracle` (`getL1Fee(bytes)`): the route planner
 * adds it to a candidate's gas, since aggregators' routes carry kilobytes of calldata a single pool doesn't.
 *
 * @since 0.0.0
 */
import { type Hex, parseAbi } from "viem"
import type { ChainClient } from "../ChainClient.ts"

/**
 * @stability unstable
 * @category abis
 * @since 0.0.0
 */
export const gasPriceOracleAbi = parseAbi(["function getL1Fee(bytes data) view returns (uint256)"])

/**
 * The L1 fee, in wei, of an operation whose calldata is `data`.
 *
 * @stability unstable
 * @category gas
 * @since 0.0.0
 */
export const l1Fee = (chain: ChainClient["Service"], data: Hex) =>
  chain.use("l1 fee", (client) =>
    client.readContract({
      address: chain.deployment.gas.gasPriceOracle,
      abi: gasPriceOracleAbi,
      functionName: "getL1Fee",
      args: [data]
    }))
