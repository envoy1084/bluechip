// Cash on the portfolio (`features/portfolio/components/CashCard.tsx`): cash ready to invest, the ways to add or take
// it out, and your latest withdrawals (`WithdrawalList.tsx`), each with where it stands.
import { shortAddress } from "@bluechip/ui/bluechip/address-chip"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { Button } from "@bluechip/ui/components/button"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { CopyIcon } from "@bluechip/ui/icons/copy-icon"
import { Icon } from "@bluechip/ui/icons/icon"
import { cn } from "@bluechip/ui/lib/cn"
import { formatMoney } from "@bluechip/ui/lib/format"
import { useState } from "react"
import { LoadProblem } from "../money/AppScreen.tsx"
import { CASH } from "../money/examples.ts"
import { type Withdrawal, WITHDRAWALS } from "./examples.ts"

/** The withdrawals list: some, none yet, loading, or didn't load. */
export type WithdrawalsState = "some" | "none" | "loading" | "failed"

const SHOWN = 3

function WithdrawalRow({ withdrawal }: { readonly withdrawal: Withdrawal }) {
  const [copied, setCopied] = useState(false)
  const failed = withdrawal.status.tone === "negative"

  return (
    <li className="flex items-center gap-3 px-5 py-2">
      <span
        aria-hidden
        className={cn(
          "grid size-8 shrink-0 place-items-center rounded-full",
          failed ? "bg-loss-wash text-loss" : "bg-g-50 text-g-600"
        )}
      >
        <Icon name="upload" size={15} />
      </span>
      <span className="grid min-w-0 flex-1">
        <b className="text-body-sm font-semibold tabular-nums">{formatMoney(withdrawal.amount)}</b>
        <span className="flex min-w-0 flex-wrap items-center gap-x-1 text-label-sm text-g-500">
          <span>{withdrawal.date},</span>
          <span className="inline-flex items-center gap-1">
            to <span title={withdrawal.to} className="font-mono tracking-[-0.01em]">{shortAddress(withdrawal.to)}</span>
            <button
              type="button"
              aria-label={copied ? "Address copied" : "Copy address"}
              onClick={() => setCopied(true)}
              className="grid size-5 shrink-0 cursor-pointer place-items-center rounded-full text-g-400 hover:bg-g-100 hover:text-ink focus-visible:outline-2 focus-visible:outline-blue"
            >
              <CopyIcon copied={copied} size={12} />
            </button>
          </span>
        </span>
      </span>
      <StatusPill tone={withdrawal.status.tone}>{withdrawal.status.label}</StatusPill>
      {withdrawal.onBase ?
        (
          <a
            href="#screen"
            aria-label="View on BaseScan"
            title="View on BaseScan"
            className="grid size-7 shrink-0 place-items-center rounded-full text-g-400 transition-colors duration-fast ease-brand hover:bg-g-50 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue"
          >
            <Icon name="external" size={14} />
          </a>
        ) :
        <span aria-hidden className="size-7 shrink-0" />}
    </li>
  )
}

/** Your latest withdrawals, newest first: the last few, the rest a tap away. */
function WithdrawalList({ state }: { readonly state: WithdrawalsState }) {
  const [expanded, setExpanded] = useState(false)
  const items = state === "some" ? WITHDRAWALS : []
  const shown = expanded ? items : items.slice(0, SHOWN)

  return (
    <section aria-label="Withdrawals" className="grid border-t border-g-100 pb-2">
      <div className="flex items-center justify-between gap-2 px-5 pt-3.5 pb-1">
        <h3 className="text-label font-semibold">Withdrawals</h3>
        {items.length > SHOWN && (
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
            className="cursor-pointer rounded-xs text-label-sm font-medium text-blue hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue"
          >
            {expanded ? "Show fewer" : `Show all ${items.length}`}
          </button>
        )}
      </div>

      {state === "loading" && (
        <div aria-busy className="grid gap-2 px-5 py-2">
          <SkeletonBlock className="h-9 w-full" />
        </div>
      )}
      {state === "failed" && <LoadProblem what="your withdrawals" size="sm" />}
      {state === "none" && (
        <div className="mx-5 mt-1 mb-2 flex items-center gap-3 rounded-[12px] px-3.5 py-3 surface-well">
          <Icon name="upload" size={16} className="shrink-0 text-g-400" />
          <p className="text-label-sm text-g-600">
            No withdrawals yet. When you send cash out, each one shows here as it goes.
          </p>
        </div>
      )}
      {shown.length > 0 && (
        <ul className="grid">
          {shown.map((withdrawal) => <WithdrawalRow key={withdrawal.id} withdrawal={withdrawal} />)}
        </ul>
      )}
    </section>
  )
}

export function CashCard({ withdrawals = "some", cash = CASH }: {
  readonly withdrawals?: WithdrawalsState
  readonly cash?: number
}) {
  return (
    <section aria-label="Cash" className="grid content-start overflow-hidden rounded-lg bg-white shadow-e2">
      <div className="grid gap-3 px-5 py-[18px]">
        <div className="flex items-center justify-between gap-2.5">
          <h2 className="text-[14.5px] font-semibold tracking-[-0.01em]">Cash</h2>
          <TickerChip symbol="USDC" size="sm" />
        </div>
        <b className="text-[26px] font-semibold tracking-[-0.035em] tabular-nums">{formatMoney(cash)}</b>
        <p className="text-label text-g-600">USDC on Base, ready to invest or withdraw.</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm">
            <Icon name="plus" size={14} />Add cash
          </Button>
          <Button variant="ghost" size="sm" disabled={cash === 0}>
            <Icon name="face-id" size={14} />Withdraw
          </Button>
        </div>
      </div>
      <WithdrawalList state={withdrawals} />
    </section>
  )
}
