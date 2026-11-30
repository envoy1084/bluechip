// Where market prices live between `MarketFeed` (the one writer) and every process's `MarketPrices` (the readers):
// Valkey's hashes of prices and multipliers, and the channel moved prices are announced on.
import { multiplierScale } from "@bluechip/chain/market/Multipliers"
import { Price } from "@bluechip/domain/market/Units"
import { VALKEY_PREFIX } from "../../platform/valkey/Valkey.ts"

/** The hash of every stock's latest price (by symbol, a `MarketPrice` as JSON). */
export const PRICES_KEY = `${VALKEY_PREFIX}prices`

/** The hash of every token's multiplier (by symbol, a decimal string). */
export const MULTIPLIERS_KEY = `${VALKEY_PREFIX}multipliers`

/** The channel moved prices are announced on (a JSON array of `MarketPrice`). */
export const PRICES_CHANNEL = `${VALKEY_PREFIX}prices:moved`

/** A share's price in dollars as a token's price (USD × 1e8): the share price times the token's multiplier. */
export const toTokenPrice = (dollars: number, multiplier: bigint): Price =>
  Price.make((BigInt(Math.round(dollars * 1e8)) * multiplier) / multiplierScale)
