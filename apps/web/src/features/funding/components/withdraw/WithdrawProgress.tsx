import type { Transfer } from "@bluechip/domain/portfolio/Transfer"
import { Outcome, OutcomeLink } from "@bluechip/ui/bluechip/outcome"
import { Button } from "@bluechip/ui/components/button"
import { useAtomValue } from "@effect/atom-react/Hooks"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { withdrawalsAtom } from "../../../../atoms/portfolio.ts"
import { explorerTxUrl } from "../../../../lib/network.ts"
import { withdrawalOutcome } from "../../model/withdrawalOutcome.ts"

/** A sent withdrawal, live: on its way, sent, or that it didn't go and the cash stayed. */
export function WithdrawProgress({ transfer, onDone }: Readonly<{ transfer: Transfer; onDone: () => void }>) {
  const withdrawals = useAtomValue(withdrawalsAtom)
  // The list refetches on each `TransferUpdated` event, so it holds this withdrawal's latest status.
  const latest = AsyncResult.isSuccess(withdrawals) ?
    withdrawals.value.items.find((item) => item.id === transfer.id) ?? transfer :
    transfer
  const text = withdrawalOutcome(latest.status, latest.amount, latest.to)

  return (
    <Outcome
      tone={text.tone}
      title={text.title}
      description={latest.status === "pending" ?
        `${text.description} It carries on if you close this.` :
        text.description}
      actions={
        <Button variant={latest.status === "pending" ? "ghost" : "secondary"} className="w-full" onClick={onDone}>
          {latest.status === "pending" ? "Close" : "Done"}
        </Button>
      }
    >
      {latest.txHash === null ?
        undefined :
        <OutcomeLink href={explorerTxUrl(latest.txHash)}>View on BaseScan</OutcomeLink>}
    </Outcome>
  )
}
