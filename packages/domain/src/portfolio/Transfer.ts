/**
 * Money moving in and out of a user's account: deposits from anywhere, withdrawals the user signs.
 *
 * @since 0.0.0
 */
import * as Schema from "effect/Schema"
import { Address, SigningRequestId, TransferId, TxHash } from "../Ids.ts"
import { StockSymbol } from "../market/Market.ts"
import { Usdc } from "../market/Units.ts"
import { CeremonyOptions } from "../WebAuthn.ts"

/**
 * What moved: USDC, or a stock's token.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const Asset = Schema.Union([Schema.Literal("USDC"), StockSymbol])

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type Asset = typeof Asset.Type

/**
 * A deposit (seen on chain) or a withdrawal (signed here). Amounts are base units: USDC has 6 decimals, shares 8.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export class Transfer extends Schema.Class<Transfer>("@bluechip/domain/portfolio/Transfer/Transfer")({
  id: TransferId,
  kind: Schema.Literals(["deposit", "withdrawal"]),
  asset: Asset,
  amount: Schema.BigInt,
  from: Address,
  to: Address,
  /** Deposits are confirmed when seen; withdrawals are pending until their transaction lands. */
  status: Schema.Literals(["pending", "confirmed", "failed"]),
  /** `null` while a withdrawal waits for the bundler to include it. */
  txHash: Schema.NullOr(TxHash),
  createdAt: Schema.DateTimeUtc
}) {}

/**
 * A withdrawal prepared on the server, for the user to approve with their passkey: the WebAuthn request options
 * (their challenge is the user operation's hash) and what it does.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export class SigningRequest extends Schema.Class<SigningRequest>("@bluechip/domain/portfolio/Transfer/SigningRequest")({
  id: SigningRequestId,
  options: CeremonyOptions,
  /** `toName`: the name it was sent to, as resolved when it was prepared; `null` for an address. */
  withdrawal: Schema.Struct({ amount: Usdc, to: Address, toName: Schema.NullOr(Schema.String) }),
  /** Whether this also deploys the account (its first transaction). */
  deploysAccount: Schema.Boolean,
  expiresAt: Schema.DateTimeUtc
}) {}

/**
 * The app's link that opens the withdraw review filled in: `to` (an address or a name) and `amount` (USDC in 6
 * decimals), as the assistant's withdrawal card and chats open it.
 *
 * **Example** (A link)
 *
 * ```ts import.meta.vitest
 * import { Usdc } from "@bluechip/domain/market/Units"
 * import { withdrawalLink } from "@bluechip/domain/portfolio/Transfer"
 *
 * withdrawalLink("bob.bchip.eth", Usdc.make(20_000_000n)) // => "/portfolio?withdrawTo=bob.bchip.eth&withdrawAmount=20000000"
 * ```
 *
 * @stability unstable
 * @category links
 * @since 0.0.0
 */
export const withdrawalLink = (to: string, amount: Usdc): string =>
  `/portfolio?withdrawTo=${encodeURIComponent(to)}&withdrawAmount=${amount.toString()}`
