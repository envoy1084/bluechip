import type { Stock } from "@bluechip/domain/market/Market"
import { Shares, valueOf } from "@bluechip/domain/market/Units"
import { Alert, AlertDescription } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { formatMoney, formatShareCount } from "@bluechip/ui/lib/format"
import { useAtomSet } from "@effect/atom-react/Hooks"
import { cashDialogAtom } from "../../../../atoms/cashDialog.ts"
import { AmountInput } from "../../../../components/fields/AmountInput.tsx"
import { shareCount, usdcDollars } from "../../../../lib/amounts.ts"
import { track } from "../../../../lib/analytics.ts"
import type { TradeFunds, TradeUnit } from "../../../../lib/tradeAmount.ts"

/**
 * The amount to buy or sell, typed in dollars or shares (the unit pill switches), with what there is to spend, quick
 * amounts, Max and the hint under it; then, for a buy with no cash or not enough, the way to add some.
 */
export function TradeAmount(
  { stock, funds, unit, text, hint, invalid, over, onText, onUnit, onMax }: Readonly<{
    stock: Stock
    funds: TradeFunds
    unit: TradeUnit
    text: string
    hint: string | null
    invalid: boolean
    over: boolean
    onText: (text: string) => void
    onUnit: (unit: TradeUnit) => void
    onMax: () => void
  }>
) {
  const openCash = useAtomSet(cashDialogAtom)
  const buying = funds.side === "buy"

  if (!stock.tradable) {
    return (
      <Alert variant="info">
        <AlertDescription>{stock.name} can't be traded right now.</AlertDescription>
      </Alert>
    )
  }

  const available = buying ?
    `${formatMoney(usdcDollars(funds.cash))} cash available` :
    `${formatShareCount(shareCount(funds.held))}${
      funds.price === null ? "" : `, worth ${formatMoney(usdcDollars(valueOf(Shares.make(funds.held), funds.price)))}`
    }`

  return (
    <>
      <AmountInput
        label={buying ? `Buy ${stock.name}` : `Sell ${stock.name}`}
        available={available}
        unit={unit}
        symbol={stock.symbol}
        text={text}
        hint={hint}
        invalid={invalid}
        quickAmounts={buying && funds.cash > BigInt(0) ? [50, 100, 150] : []}
        onMax={(buying ? funds.cash : funds.held) === BigInt(0) ? undefined : onMax}
        onTextChange={onText}
        onUnitChange={onUnit}
      />

      {buying && (funds.cash === BigInt(0) || over) ?
        (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md px-3.5 py-2.5 surface-well">
            <span className="text-label text-g-700">
              {funds.cash === BigInt(0) ? `Add cash to buy ${stock.name}.` : "Add cash, or lower the amount."}
            </span>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                track({ _tag: "add_cash_opened", entry: "buy_box" })
                openCash("add")
              }}
            >
              <Icon name="plus" size={14} />Add cash
            </Button>
          </div>
        ) :
        null}
    </>
  )
}
