/**
 * Balances on the devnet: USDC, WETH and cbBTC by writing their balance slot (each keeps balances in a mapping from
 * the account), the stocks by minting (B20 tokens keep balances out of reach of storage writes). Sending tokens out
 * of an account impersonates it, as a transfer made with its key elsewhere would.
 *
 * @since 0.0.0
 */
import type { Deployment } from "@bluechip/chain/Deployment"
import { tokenOf } from "@bluechip/chain/market/Calls"
import type { RouteToken } from "@bluechip/domain/trading/Route"
import * as Effect from "effect/Effect"
import {
  type Address,
  decodeFunctionResult,
  encodeAbiParameters,
  encodeFunctionData,
  erc20Abi,
  type Hex,
  keccak256,
  parseAbi
} from "viem"
import { ADMIN } from "./Accounts.ts"
import type { Anvil } from "./Anvil.ts"

const mintAbi = parseAbi(["function mint(address to, uint256 amount)"])

// FiatTokenV2_2 (USDC, cbBTC) keeps `balanceAndBlacklistStates` in slot 9, the balance in its low 255 bits; WETH9
// keeps `balanceOf` in slot 3 (read on Base).
const BALANCE_SLOTS: Partial<Record<RouteToken, bigint>> = { USDC: BigInt(9), cbBTC: BigInt(9), WETH: BigInt(3) }

/**
 * The decimals of a route's token: USDC's 6, WETH's 18, cbBTC's and every stock's 8.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.0
 */
export const decimalsOf = (token: RouteToken): number => token === "USDC" ? 6 : token === "WETH" ? 18 : 8

/**
 * The storage slot of `account`'s balance of `token`, for the tokens that keep it in storage.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.0
 */
export const balanceSlot = (token: RouteToken, account: Address): Hex | undefined => {
  const slot = BALANCE_SLOTS[token]
  return slot === undefined
    ? undefined
    : keccak256(encodeAbiParameters([{ type: "address" }, { type: "uint256" }], [account, slot]))
}

/**
 * `account`'s balance of `token`.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.0
 */
export const balanceOf = (anvil: Anvil["Service"], deployment: Deployment, account: Address, token: RouteToken) =>
  anvil.call({
    to: tokenOf(deployment, token),
    data: encodeFunctionData({ abi: erc20Abi, functionName: "balanceOf", args: [account] })
  }).pipe(Effect.map((data) => decodeFunctionResult({ abi: erc20Abi, functionName: "balanceOf", data })))

/**
 * Adds `amount` of `token` to `account`'s balance, without a transfer.
 *
 * @stability unstable
 * @category controls
 * @since 0.0.0
 */
export const fund = Effect.fnUntraced(
  function*(anvil: Anvil["Service"], deployment: Deployment, account: Address, token: RouteToken, amount: bigint) {
    const slot = balanceSlot(token, account)
    if (slot === undefined) {
      return yield* anvil.send(`minting ${token}`, {
        to: tokenOf(deployment, token),
        data: encodeFunctionData({ abi: mintAbi, functionName: "mint", args: [account, amount] })
      }).pipe(Effect.asVoid)
    }
    const held = yield* balanceOf(anvil, deployment, account, token)
    yield* anvil.setStorage(tokenOf(deployment, token), slot, held + amount)
  }
)

/**
 * Sends `amount` of `token` from `from` to `to`, signed as `from` (a smart account too). `from` keeps its ETH: the
 * gas is lent, then taken back.
 *
 * @stability unstable
 * @category controls
 * @since 0.0.0
 */
export const transfer = Effect.fnUntraced(function*(
  anvil: Anvil["Service"],
  deployment: Deployment,
  options: {
    readonly token: RouteToken
    readonly from: Address
    readonly to?: Address | undefined
    readonly amount: bigint
  }
) {
  const eth = yield* anvil.use("eth_getBalance", (client) => client.getBalance({ address: options.from }))
  yield* anvil.setBalance(options.from, eth + BigInt(10) ** BigInt(18))
  return yield* anvil.impersonating(
    options.from,
    anvil.send(`sending ${options.token} out`, {
      from: options.from,
      to: tokenOf(deployment, options.token),
      data: encodeFunctionData({
        abi: erc20Abi,
        functionName: "transfer",
        args: [options.to ?? ADMIN, options.amount]
      })
    })
  ).pipe(Effect.ensuring(Effect.ignore(anvil.setBalance(options.from, eth))))
})
