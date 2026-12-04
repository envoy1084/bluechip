/**
 * ERC-8004's registries from Base: listing an agent (`register`, from the account, which then owns its token), finding
 * the listing in an operation's logs, and reading its feedback.
 *
 * @since 0.0.0
 */
import { type Address, encodeFunctionData, type Hex, type Log, parseAbi, parseEventLogs } from "viem"

/**
 * The parts of the Identity and Reputation Registries bluechip uses.
 *
 * @stability unstable
 * @category abis
 * @since 0.0.0
 */
export const erc8004Abi = parseAbi([
  "function register(string agentURI) returns (uint256 agentId)",
  "event Registered(uint256 indexed agentId, string agentURI, address indexed owner)",
  "function getClients(uint256 agentId) view returns (address[])",
  "function getSummary(uint256 agentId, address[] clientAddresses, string tag1, string tag2) view returns (uint64 count, int128 summaryValue, uint8 summaryValueDecimals)"
])

/**
 * The call listing an agent at `agentURI`, made from the account that will own it.
 *
 * **Example** (A listing's call)
 *
 * ```ts import.meta.vitest
 * import { registerCall } from "@bluechip/chain/ens/Erc8004"
 *
 * registerCall("0x8004A169FB4a3325136EB29fA0ceB6D2e539a432", "https://example.com/a.json").to // => "0x8004A169FB4a3325136EB29fA0ceB6D2e539a432"
 * ```
 *
 * @stability unstable
 * @category calls
 * @since 0.0.0
 */
export const registerCall = (registry: Address, agentURI: string): { readonly to: Address; readonly data: Hex } => ({
  to: registry,
  data: encodeFunctionData({ abi: erc8004Abi, functionName: "register", args: [agentURI] })
})

/**
 * The id `owner` was given for `agentURI` by `registry`, from logs holding its `Registered` event, or `null`.
 *
 * @stability unstable
 * @category reading
 * @since 0.0.0
 */
export const registeredIn = (
  logs: ReadonlyArray<Log>,
  registry: Address,
  owner: Address,
  agentURI: string
): bigint | null => {
  const found = parseEventLogs({ abi: erc8004Abi, eventName: "Registered", logs: [...logs], strict: false }).find((
    log
  ) =>
    log.address.toLowerCase() === registry.toLowerCase() &&
    log.args.owner?.toLowerCase() === owner.toLowerCase() &&
    log.args.agentURI === agentURI
  )
  return found?.args.agentId ?? null
}
