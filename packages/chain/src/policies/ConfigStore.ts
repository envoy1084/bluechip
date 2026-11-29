/**
 * Where a policy stores a configuration: `TradePolicy` and `TradeGuard` write each packed configuration once, as the
 * code of a data contract at the CREATE2 address its bytes determine (Solady's `SSTORE2.writeCounterfactual`, salt 0,
 * from the policy), so a renewal with the same configuration writes nothing and its address is known before it lands.
 *
 * @since 0.0.0
 */
import { type Address, concat, getContractAddress, type Hex, keccak256, numberToHex, size } from "viem"

/**
 * The data contract's creation code for `data`: Solady's `61 ‖ uint16(n + 1) ‖ 80600a3d393df3 ‖ 00 ‖ data`, which
 * returns `00 ‖ data` as its code.
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.0
 */
export const dataContractInitCode = (data: Hex): Hex =>
  concat(["0x61", numberToHex(size(data) + 1, { size: 2 }), "0x80600a3d393df300", data])

/**
 * Where `policy` stores the packed configuration `data`.
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.0
 */
export const configPointer = (policy: Address, data: Hex): Address =>
  getContractAddress({
    opcode: "CREATE2",
    from: policy,
    salt: numberToHex(0, { size: 32 }),
    bytecodeHash: keccak256(dataContractInitCode(data))
  })
