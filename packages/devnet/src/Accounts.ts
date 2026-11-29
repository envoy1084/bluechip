/**
 * The devnet's own accounts: Anvil's development accounts, which hold test ETH on local chains only.
 *
 * @since 0.0.0
 */
import { type Address, type Hex, toHex } from "viem"
import { mnemonicToAccount } from "viem/accounts"

const developmentKey = (addressIndex: number): Hex =>
  toHex(
    mnemonicToAccount("test test test test test test test test test test test junk", { addressIndex })
      .getHdKey().privateKey!
  )

/**
 * Anvil's first development account: the admin, minter and operator of the devnet's stock tokens, and the trader
 * that moves pools.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const ADMIN: Address = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266"

/**
 * Alto's keys: Anvil's development accounts 8 (executor) and 9 (utility).
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const BUNDLER_KEYS = { executor: developmentKey(8), utility: developmentKey(9) } as const
