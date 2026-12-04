/**
 * An account's primary name on Base (ENSIP-19): the call that sets it on ENS's `L2ReverseRegistrar`, from the account
 * itself.
 *
 * @since 0.0.0
 */
import { type Address, encodeFunctionData, type Hex, parseAbi } from "viem"

const reverseRegistrarAbi = parseAbi(["function setName(string name) returns (bytes32)"])

/**
 * The call that makes `name` the calling account's primary name on the chain `reverseRegistrar` is on.
 *
 * **Example** (Setting alice.bchip.eth)
 *
 * ```ts import.meta.vitest
 * import { primaryNameCall } from "@bluechip/chain/ens/PrimaryName"
 *
 * const call = primaryNameCall("0x0000000000D8e504002cC26E3Ec46D81971C1664", "alice.bchip.eth")
 * call.to // => "0x0000000000D8e504002cC26E3Ec46D81971C1664"
 * ```
 *
 * @stability unstable
 * @category calls
 * @since 0.0.0
 */
export const primaryNameCall = (
  reverseRegistrar: Address,
  name: string
): { readonly to: Address; readonly data: Hex } => ({
  to: reverseRegistrar,
  data: encodeFunctionData({ abi: reverseRegistrarAbi, functionName: "setName", args: [name] })
})
