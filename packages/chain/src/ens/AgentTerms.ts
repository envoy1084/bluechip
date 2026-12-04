/**
 * Where Base keeps what an agent's session runs on, for checking an agent's name: Smart Sessions keys a session's user
 * operation policy by `keccak256(account ‖ permissionId)` (its `ConfigId`), `TradeGuard.configOf` answers the
 * configuration stored under it, and `AgentConfigs.termsOf` hashes that configuration's terms.
 *
 * @since 0.0.0
 */
import * as SmartSession from "@namera-ai/contracts/SmartSession"
import { type Address, encodePacked, type Hex, keccak256 } from "viem"
import { agentConfigsAbi, tradeGuardAbi } from "../policies/Deployed.ts"

/**
 * The id Smart Sessions configures an account's session's user operation policy under.
 *
 * **Example** (A config id)
 *
 * ```ts import.meta.vitest
 * import { userOpConfigId } from "@bluechip/chain/ens/AgentTerms"
 *
 * userOpConfigId("0x00000000000000000000000000000000000000aa", `0x${"11".repeat(32)}`).length // => 66
 * ```
 *
 * @stability unstable
 * @category agents
 * @since 0.0.0
 */
export const userOpConfigId = (account: Address, permissionId: Hex): Hex =>
  keccak256(encodePacked(["address", "bytes32"], [account, permissionId]))

/**
 * The reads that answer what Base holds for a session: `configOf` on its guard, then `termsOf` on its `AgentConfigs`.
 *
 * @stability unstable
 * @category agents
 * @since 0.0.0
 */
export const agentTermsReads = (input: {
  readonly account: Address
  readonly permissionId: Hex
  readonly guard: Address
  readonly agentConfigs: Address
}) => ({
  config: {
    address: input.guard,
    abi: tradeGuardAbi,
    functionName: "configOf",
    args: [userOpConfigId(input.account, input.permissionId), SmartSession.addressV1, input.account]
  } as const,
  terms: (config: Address) => ({
    address: input.agentConfigs,
    abi: agentConfigsAbi,
    functionName: "termsOf",
    args: [config]
  } as const)
})
