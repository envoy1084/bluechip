/**
 * Nonce lanes: each agent sends on a lane of its own, its own sequence at the EntryPoint, so an account's agents never
 * wait on each other; the owner's operations use the root validator's key and never wait on agents. Kernel routes an
 * operation through Smart Sessions by its nonce key (`mode 0x00 ‖ type 0x01 ‖ validator ‖ 2 bytes`), and the last two
 * bytes are free: 65,536 lanes. The same layout as Namera's `Grant.toAccount({ lane })`.
 *
 * @since 0.0.0
 */
import * as SmartSession from "@namera-ai/contracts/SmartSession"
import { hexToBigInt } from "viem"

/**
 * How many lanes an account has.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const LANES = 65_536

/**
 * The nonce key of the owner's operations: the root validator's, 0.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const OWNER_NONCE_KEY = BigInt(0)

/**
 * Whether `lane` is one of an account's lanes.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.0
 */
export const isLane = (lane: number): boolean => Number.isSafeInteger(lane) && lane >= 0 && lane < LANES

/**
 * The nonce key an agent's operations on `lane` use: Kernel's key for Smart Sessions (validator type 1 at bit 176,
 * its address from bit 16), ending with the lane.
 *
 * **Example** (Lane 7)
 *
 * ```ts import.meta.vitest
 * import { agentNonceKey } from "@bluechip/chain/account/Lanes"
 *
 * agentNonceKey(7) & 0xffffn // => 7n
 * ```
 *
 * @stability unstable
 * @category getters
 * @since 0.0.0
 */
export const agentNonceKey = (lane: number): bigint => {
  if (!isLane(lane)) throw new Error(`lane ${lane} isn't 0 to ${LANES - 1}`)
  return (BigInt(1) << BigInt(176)) | (hexToBigInt(SmartSession.addressV1) << BigInt(16)) | BigInt(lane)
}

/**
 * The lane of an agent's nonce key, or `undefined` for a key that doesn't send through Smart Sessions.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.0
 */
export const laneOf = (key: bigint): number | undefined =>
  (key & ~BigInt(LANES - 1)) === agentNonceKey(0) ? Number(key & BigInt(LANES - 1)) : undefined
