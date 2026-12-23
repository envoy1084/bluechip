// One item of activity (`features/activity/components/ActivityEntry.tsx`) on the web app's shared trade row
// (`components/TradeRow.tsx`), with who sent it (`WhoChip.tsx`); a trade not sent yet (`UnsentEntry.tsx`) says why it
// waits or what stopped it, and opens nothing.
import { AgentAvatar } from "@bluechip/ui/bluechip/agent-avatar"
import { EnsName } from "@bluechip/ui/bluechip/ens-name"
import { IllustrationTile } from "@bluechip/ui/bluechip/illustration-tile"
import { LimitNotice } from "@bluechip/ui/bluechip/limit-notice"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { WaitingNote } from "@bluechip/ui/bluechip/waiting-note"
import { Button } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { cn } from "@bluechip/ui/lib/cn"
import { opens } from "../money/opens.ts"
import type { ExampleActivity, TradeFacts, Who } from "./examples.ts"

const CHIP =
  "inline-flex h-[18px] w-fit shrink-0 items-center gap-1 rounded-full bg-g-100 px-1.5 text-caption-sm font-medium whitespace-nowrap text-g-700"

/** Who asked, as a small grey chip: an agent with its butterfly, you with an icon. */
function WhoChip({ who }: { readonly who: Who }) {
  if (who._tag === "agent") {
    return (
      <span className={cn(CHIP, "pl-0.5")}>
        <AgentAvatar seed={who.id} size="sm" className="size-[18px] rounded-full [&_canvas]:w-3" />
        {who.name}
      </span>
    )
  }
  return (
    <span className={CHIP}>
      <Icon name="user" size={12} />You
    </span>
  )
}

function Lead({ item }: { readonly item: ExampleActivity }) {
  if (item.lead._tag === "stock") {
    return <TickerChip aria-hidden symbol={item.lead.symbol} size="md" className="mt-0.5 self-start" />
  }
  return <IllustrationTile name={item.lead.kind === "deposit" ? "chip-stack" : "paper-plane"} />
}

/** "To jesse.base.eth on Base": a transfer's counterparty by name, which opens nothing inside the row. */
function Counterparty({ item }: { readonly item: ExampleActivity }) {
  return (
    <span className="flex max-w-full min-w-0 items-baseline gap-1">
      <span className="shrink-0">{item.lead._tag === "cash" && item.lead.kind === "deposit" ? "From" : "To"}</span>
      <EnsName name={item.transfer?.name ?? ""} interactive={false} />
      <span className="shrink-0">on Base</span>
    </span>
  )
}

/** What a filled trade moved, and how its price compared with Chainlink's. */
function Facts({ fill }: { readonly fill: TradeFacts }) {
  const facts = [
    { label: fill.side === "buy" ? "You paid" : "You got", value: fill.paid },
    { label: fill.side === "buy" ? "Shares bought" : "Shares sold", value: fill.shares },
    { label: "Price", value: fill.price },
    { label: "Fair price check", value: fill.fairPrice }
  ]

  return (
    <span className="mt-1 grid grid-cols-2 gap-3 rounded-[10px] px-3 py-2.5 surface-well sm:grid-cols-4">
      {facts.map((fact) => (
        <span key={fact.label} className="grid content-start gap-0.5">
          <span className="text-caption text-g-500">{fact.label}</span>
          <span className="text-[13.5px] font-semibold text-ink tabular-nums">{fact.value}</span>
        </span>
      ))}
    </span>
  )
}

const TONES = { plain: null, failed: "bg-[linear-gradient(180deg,#fff8f6,#fff3ef)]" } as const

/** One item, opening its details when pressed (`onOpen`); a trade not sent yet doesn't open. */
export function ActivityEntry({ item, onOpen }: { readonly item: ExampleActivity; readonly onOpen?: () => void }) {
  const failed = item.problem !== undefined
  const body = (
    <>
      <Lead item={item} />
      <span className="grid min-w-0 gap-1.5">
        {/* The time keeps the top right corner on a phone too; the title and its pill wrap beside it. */}
        <span className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <b className="text-[14.5px] font-semibold tracking-[-0.01em]">{item.title}</b>
            <StatusPill tone={item.status.tone}>{item.status.label}</StatusPill>
          </span>
          <time dateTime={item.at.toISOString()} className="text-label-sm text-g-500 tabular-nums">{item.time}</time>
        </span>

        {item.who === undefined && failed ?
          null :
          (
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-label-sm text-g-500">
              {item.who === undefined ? null : <WhoChip who={item.who} />}
              {failed || item.trade?.filled === true || item.detail === null ?
                null :
                (
                  <span className="min-w-0">
                    {item.transfer?.name === undefined ? item.detail : <Counterparty item={item} />}
                  </span>
                )}
            </span>
          )}

        {item.problem === undefined ?
          null :
          (
            <span className="flex items-start gap-1.5 text-label-sm font-[550] text-loss">
              <Icon name="error" size={14} className="mt-px shrink-0" />
              {item.problem}
            </span>
          )}

        {item.trade?.filled === true ? <Facts fill={item.trade} /> : null}

        {item.waiting === undefined
          ? null
          : <WaitingNote reason={item.waiting.reason} retryAt={item.waiting.retryAt} />}
        {item.limit === undefined ? null : (
          <LimitNotice
            title={item.limit.title}
            resetsAt={item.limit.resetsAt}
            lift={item.limit.lift}
            action={<Button variant="secondary" size="sm" onClick={opens("your plan")}>See your plan</Button>}
          >
            {item.limit.sentence}
          </LimitNotice>
        )}
      </span>
    </>
  )
  const layout = "grid w-full grid-cols-[auto_minmax(0,1fr)] gap-3.5 px-5 py-4 text-left"

  return (
    <li className={cn("border-b border-g-100 last:border-b-0", TONES[failed ? "failed" : "plain"])}>
      {onOpen === undefined || item.unsent === true ? <div className={layout}>{body}</div> : (
        <button
          type="button"
          onClick={onOpen}
          className={cn(
            layout,
            "cursor-pointer transition-colors hover:bg-g-50/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue"
          )}
        >
          {body}
        </button>
      )}
    </li>
  )
}
