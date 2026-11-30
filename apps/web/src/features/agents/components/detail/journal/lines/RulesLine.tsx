import type { StockSymbol } from "@bluechip/domain/market/Market"
import { IllustrationTile } from "@bluechip/ui/bluechip/illustration-tile"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { WhoChip } from "../../../../../../components/WhoChip.tsx"
import { RULES_AUTHOR, RULES_ILLUSTRATION, RULES_TITLE, rulesDetail } from "../../../../model/journalText.ts"
import type { RulesMoment } from "../../../../model/journalTimeline.ts"
import { Line } from "./LineFrame.tsx"

/** Its rules locked, changed, renewed or run out: by whom, what changed, and its stocks. */
export function RulesLine(
  { moment, nameOf }: Readonly<{
    moment: RulesMoment
    nameOf: (symbol: StockSymbol) => string
  }>
) {
  const showsStocks = moment.change === "locked" || moment.change === "changed"

  return (
    <Line
      lead={<IllustrationTile name={RULES_ILLUSTRATION[moment.change]} />}
      title={RULES_TITLE[moment.change]}
      at={moment.at}
    >
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-label-sm text-g-600">
        {moment.change === "ranOut" ?
          null :
          <WhoChip who={{ _tag: "source", source: moment.by }}>{RULES_AUTHOR[moment.by]}</WhoChip>}
        <span className="min-w-0">{rulesDetail(moment)}</span>
      </span>
      {showsStocks && moment.stocks.length > 0 ?
        (
          <span className="flex flex-wrap items-center gap-1.5">
            {moment.stocks.map((symbol) => (
              <span key={symbol} title={nameOf(symbol)} className="inline-flex">
                <TickerChip symbol={symbol} size="sm" />
              </span>
            ))}
          </span>
        ) :
        null}
    </Line>
  )
}
