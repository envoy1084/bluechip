import { describeLeg } from "@bluechip/domain/intents/Describe"
import type { Intent } from "@bluechip/domain/intents/Intent"
import { Shares, sharesFor, Usdc, valueOf } from "@bluechip/domain/market/Units"
import { FeeRow } from "@bluechip/ui/bluechip/fee-row"
import { OrderPreview } from "@bluechip/ui/bluechip/order-preview"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { Alert, AlertDescription } from "@bluechip/ui/components/alert"
import { Button, ButtonLink } from "@bluechip/ui/components/button"
import { Spinner } from "@bluechip/ui/components/spinner"
import { TextMorph } from "@bluechip/ui/components/text-morph"
import { Icon } from "@bluechip/ui/icons/icon"
import { formatMoney, formatShareCount } from "@bluechip/ui/lib/format"
import { useAtomValue } from "@effect/atom-react/Hooks"
import { useHotkeys } from "@tanstack/react-hotkeys"
import { Link } from "@tanstack/react-router"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { useStockLookup } from "../../../../hooks/useStockLookup.ts"
import { usePlanFeeRate } from "../../../../hooks/useTradeFee.ts"
import { priceDollars, shareCount, usdcDollars } from "../../../../lib/amounts.ts"
import { feeLineOf } from "../../../../lib/feeWords.ts"
import { approvalFeeAtom } from "../../atoms/intents.ts"
import type { ApprovalEnd, useApproveIntent } from "../../hooks/useApproveIntent.ts"
import { expiresIn } from "../../model/intentText.ts"
import { LegChips } from "../LegChips.tsx"
import { SentTrades } from "./SentTrades.tsx"

type Approval = ReturnType<typeof useApproveIntent>

/** Each trade one Face ID sends: the trade, the price now and what it gets at it, and its step in a plan. */
function Trades({ trades }: Readonly<{ trades: ReadonlyArray<Intent> }>) {
  const { nameOf, stockOf } = useStockLookup()

  return (
    <ul className="grid divide-y divide-ink/5 rounded-md bg-g-50 px-3.5">
      {trades.map((intent) => {
        const stock = stockOf(intent.leg.symbol)
        const price = stock?.price?.price ?? stock?.reference?.price ?? null
        const { amount, side } = intent.leg
        // "You get about 0.26 shares at $190.62 a share", what a sale brings in, or how much of a stock a switch moves.
        const estimate = price === null ?
          null :
          "usdc" in amount ?
          `You get about ${formatShareCount(shareCount(sharesFor(Usdc.make(amount.usdc), price)))}` :
          side === "switch" ?
          `About ${formatMoney(usdcDollars(valueOf(Shares.make(amount.shares), price)))} of ${
            nameOf(intent.leg.symbol)
          }` :
          `You receive about ${formatMoney(usdcDollars(valueOf(Shares.make(amount.shares), price)))}`
        const atPrice = price === null ? null : `${estimate} at ${formatMoney(priceDollars(price))} a share`
        // A plan can trade one stock twice, in two steps: the step tells them apart.
        const step = intent.batch !== null && intent.batch.wave > 0 ? `step ${intent.batch.wave + 1} of the plan` : null
        const line = atPrice === null ? step : step === null ? atPrice : `${atPrice}, ${step}`

        return (
          <li key={intent.id} className="flex items-center gap-3 py-2.5">
            <LegChips leg={intent.leg} size="sm" />
            <div className="grid min-w-0 flex-1 gap-0.5">
              <b className="text-label font-semibold">{describeLeg(intent.leg, nameOf)}</b>
              {line === null ? null : <span className="text-label-sm text-g-500 tabular-nums">{line}</span>}
            </div>
          </li>
        )
      })}
    </ul>
  )
}

/**
 * The body of an agent's trade waiting for you, the same on the approvals page, in the sheet and in a chat's trade
 * card: every trade one Face ID sends (price now, what each gets, its step in a plan), bluechip's fee on all
 * of them, why it needs you, when the
 * approval runs out, and Approve with Face ID or Decline (for all of them). Once approved it follows each trade sent
 * to its end; declined, it says nothing moved. A Face ID you close is a quiet note, and the approval waits on. With
 * no answer after Face ID, it says the outcome isn't known yet and links to Activity.
 */
export function ApprovalBody(
  { approval, together, now, shortcuts = false, onHandled, onReleased, onDone }: Readonly<{
    approval: Approval
    together: ReadonlyArray<Intent>
    now: Date
    /** A approves and D declines while the trade waits. */
    shortcuts?: boolean
    /** Approve or Decline was pressed: the caller may keep the card until Done. */
    onHandled?: () => void
    /** Nothing was sent after all (Face ID closed, a refusal): the card need not be kept. */
    onReleased?: () => void
    onDone?: () => void
  }>
) {
  const { approve, decline, flow, intent } = approval
  const trades = [intent, ...together]
  const busy = flow.status === "preparing" || flow.status === "signing" || flow.status === "declining"
  const answered = flow.status === "approved" || flow.status === "declined" || flow.status === "unknown"
  // The fee approving pays, priced for every trade approving sends (a plan's one fee, on its larger side): a shimmer
  // while it's priced, the plan's rate alone if it can't be.
  const priced = useAtomValue(approvalFeeAtom(intent.id))
  const rate = usePlanFeeRate()
  const fee = AsyncResult.isSuccess(priced) ?
    (priced.value === null ? null : feeLineOf(priced.value, null)) :
    AsyncResult.isFailure(priced) ?
    rate :
    rate === null ?
    null :
    { ...rate, state: "loading" as const }

  // Kept from the press, since a trade leaves the server's list as soon as it's sent, and let go when nothing was. One
  // whose answer never came stays, with where to look.
  const answer = (press: () => Promise<ApprovalEnd>) => {
    onHandled?.()
    void press().then((ended) => {
      if (ended === "cancelled" || ended === "failed") onReleased?.()
    })
  }
  const onApprove = () => answer(approve)
  const onDecline = () => answer(decline)
  // Only the row with the shortcuts registers them: a list of approvals would otherwise register A and D once per row.
  useHotkeys(
    shortcuts ?
      [
        { hotkey: "A", callback: onApprove, options: { meta: { name: "Approve with Face ID" } } },
        { hotkey: "D", callback: onDecline, options: { meta: { name: "Decline" } } }
      ] :
      [],
    { enabled: !busy && !answered }
  )

  if (flow.status === "approved") return <SentTrades trades={trades} onDone={onDone} />
  if (flow.status === "unknown") {
    return (
      <div className="grid gap-3">
        <Alert variant="warning">
          <AlertDescription>{flow.message}</AlertDescription>
        </Alert>
        <div className="flex flex-wrap justify-end gap-2">
          <ButtonLink variant="secondary" size="sm" render={<Link to="/activity" />}>Open Activity</ButtonLink>
          {onDone === undefined ? null : <Button variant="ghost" size="sm" onClick={onDone}>Done</Button>}
        </div>
      </div>
    )
  }
  if (flow.status === "declined") {
    return (
      onDone === undefined ? null : (
        <div className="flex justify-end">
          <Button variant="secondary" size="sm" onClick={onDone}>Done</Button>
        </div>
      )
    )
  }

  return (
    <div className="grid gap-3">
      <Trades trades={trades} />
      {fee === null ? null : (
        <OrderPreview>
          <FeeRow state={fee.state} rate={fee.rate} {...(fee.amount === undefined ? {} : { amount: fee.amount })} />
        </OrderPreview>
      )}
      {intent.expiresAt === null ?
        null :
        <StatusPill tone="attention" icon="clock">{expiresIn(intent.expiresAt, now)}</StatusPill>}

      {flow.status === "failed" ?
        (
          <Alert variant="destructive">
            <AlertDescription>{flow.message}</AlertDescription>
          </Alert>
        ) :
        flow.status === "cancelled" ?
        <output className="block text-label-sm text-g-600">{flow.message}</output> :
        null}

      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button
          variant="ghost"
          size="sm"
          loading={flow.status === "declining"}
          disabled={busy}
          aria-keyshortcuts={shortcuts ? "D" : undefined}
          onClick={onDecline}
        >
          {together.length === 0 ? "Decline" : "Decline all"}
        </Button>
        <Button
          size="sm"
          disabled={busy}
          aria-busy={busy || undefined}
          aria-keyshortcuts={shortcuts ? "A" : undefined}
          onClick={onApprove}
        >
          {flow.status === "preparing" || flow.status === "signing" ?
            <Spinner size={14} /> :
            <Icon name="face-id" size={14} />}
          <TextMorph>
            {flow.status === "signing" ?
              "Waiting for Face ID…" :
              together.length === 0 ?
              "Approve with Face ID" :
              `Approve ${together.length + 1} trades with Face ID`}
          </TextMorph>
        </Button>
      </div>
    </div>
  )
}
