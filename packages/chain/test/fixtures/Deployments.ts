import type { Deployment } from "@bluechip/chain/Deployment"
import { baseDeployment } from "@bluechip/chain/deployments/Base"
import type { Address } from "viem"

/** NVDA's price source on {@link wideDeployment}: an `IPriceSource`, made up. */
export const NVDA_SOURCE: Address = "0x00000000000000000000000000000000005005ce"

/**
 * Base's deployment as a chain with 18-decimal cash and 18-decimal stocks would list it: AAPL on an 18-decimal
 * Chainlink feed, NVDA on a price source, the rest as on Base.
 */
export const wideDeployment: Deployment = {
  ...baseDeployment,
  usdcDecimals: 18,
  stocks: baseDeployment.stocks.map((stock) => ({
    ...stock,
    decimals: 18,
    price: stock.symbol === "NVDA"
      ? { source: NVDA_SOURCE }
      : stock.symbol === "AAPL" && "chainlink" in stock.price
      ? { chainlink: stock.price.chainlink, decimals: 18 }
      : stock.price
  }))
}
