import type { StockSymbol } from "@bluechip/domain/market/Market"
import { Shares } from "@bluechip/domain/market/Units"
import type { ShareLimit } from "@bluechip/domain/policies/UnitLimits"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { InputGroup, InputGroupInput, InputGroupText } from "@bluechip/ui/components/input-group"
import { useState } from "react"
import { type ShareLimitPatch, withShareLimit } from "../../../model/shareLimits.ts"

// A stock token has 8 decimals.
const SHARE_SCALE = 100_000_000

const sharesText = (shares: bigint | undefined): string =>
  shares === undefined ? "" : String(Number(shares) / SHARE_SCALE)

function SharesInput(
  { label, value, onChange }: Readonly<{
    label: string
    value: bigint | undefined
    onChange: (shares: Shares | null) => void
  }>
) {
  const [text, setText] = useState<string | null>(null)

  return (
    <InputGroup size="sm" className="w-[132px] shrink-0 bg-white font-semibold">
      <InputGroupInput
        aria-label={label}
        inputMode="decimal"
        autoComplete="off"
        placeholder="No limit"
        className="text-right tabular-nums"
        value={text ?? sharesText(value)}
        onChange={(event) => {
          const typed = event.currentTarget.value.replace(/[^\d.]/g, "")
          setText(typed)
          if (typed === "") return onChange(null)
          const shares = Number(typed)
          if (Number.isFinite(shares)) onChange(Shares.make(BigInt(Math.round(shares * SHARE_SCALE))))
        }}
        onBlur={() => setText(null)}
      />
      <InputGroupText>shares</InputGroupText>
    </InputGroup>
  )
}

/**
 * The most shares of each stock it trades that it may move at once and in a day, whatever the price. A stock left
 * empty has no share limit; one typed only one way holds both ways.
 */
export function ShareLimitsField(
  { label, value, symbols, nameOf, problem, onChange }: Readonly<{
    label: string
    value: ReadonlyArray<ShareLimit>
    /** The stocks it trades, in order. */
    symbols: ReadonlyArray<StockSymbol>
    nameOf: (symbol: StockSymbol) => string
    problem?: string | undefined
    onChange: (limits: ReadonlyArray<ShareLimit>) => void
  }>
) {
  const change = (symbol: StockSymbol, patch: ShareLimitPatch) =>
    onChange(withShareLimit(value, symbols, symbol, patch))

  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 text-[13.5px] font-medium text-g-700">{label}</legend>
      <div className="grid divide-y divide-g-200/70 overflow-hidden rounded-[12px] surface-well">
        {symbols.map((symbol) => {
          const limit = value.find((each) => each.symbol === symbol)
          const name = nameOf(symbol)
          return (
            <div key={symbol} className="grid gap-2.5 px-3.5 py-3">
              <span className="flex min-w-0 items-center gap-2.5">
                <TickerChip symbol={symbol} size="sm" />
                <b className="truncate text-[13.5px] font-semibold">{name}</b>
              </span>
              <div className="flex flex-wrap items-center justify-between gap-2 text-label-sm text-g-500">
                <span>At once</span>
                <SharesInput
                  label={`${name} shares at once`}
                  value={limit?.perOperation}
                  onChange={(perOperation) => change(symbol, { perOperation })}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-label-sm text-g-500">
                <span>A day</span>
                <SharesInput
                  label={`${name} shares a day`}
                  value={limit?.perDay}
                  onChange={(perDay) => change(symbol, { perDay })}
                />
              </div>
            </div>
          )
        })}
      </div>
      {problem === undefined ? null : <p className="text-label-sm font-medium text-loss">{problem}</p>}
    </fieldset>
  )
}
