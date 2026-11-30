import type { Stock } from "@bluechip/domain/market/Market"
import { Alert, AlertDescription, AlertTitle } from "@bluechip/ui/components/alert"
import { useMarketStatus } from "../../hooks/useMarketStatus.ts"
import { referenceGap } from "../ReferenceGap.tsx"

/**
 * What to look at twice before signing: paused prices (once there is a trade to sign, since the page's banner already
 * says prices are paused), the stock market and Chainlink far apart, a trade that would wait for sponsored gas, and
 * why the last try didn't go.
 */
export function TradeChecks(
  { stock, quoted, waitsForGas, failure }: Readonly<{
    stock: Stock
    quoted: boolean
    waitsForGas: boolean
    failure: string | null
  }>
) {
  const status = useMarketStatus()
  const gap = referenceGap(stock)
  const paused = status?.session === "paused" && quoted
  const apart = gap !== null && Math.abs(gap) > 1

  return (
    <>
      {paused || apart ?
        (
          <Alert variant="warning">
            <AlertTitle>{paused ? "Prices are paused" : "Prices disagree"}</AlertTitle>
            <AlertDescription>
              {paused ?
                "It's the weekend or a holiday: Chainlink shows the last price before the pause, and the pool may have moved since. Trades must stay within 0.5% of it." :
                `The stock market and Chainlink are ${
                  Math.abs(gap!).toFixed(1)
                }% apart. The trade is checked against Chainlink's price.`}
            </AlertDescription>
          </Alert>
        ) :
        null}

      {waitsForGas ?
        (
          <Alert variant="warning">
            <AlertTitle>Sponsored gas is spent</AlertTitle>
            <AlertDescription>
              This month's sponsored gas is used up, and your gas setting doesn't pay from your cash. Change it in
              Settings to trade now.
            </AlertDescription>
          </Alert>
        ) :
        null}

      {failure === null ? null : (
        <Alert variant="destructive">
          <AlertDescription>{failure}</AlertDescription>
        </Alert>
      )}
    </>
  )
}
