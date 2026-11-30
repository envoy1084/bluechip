// The top bar's approvals and their sheet (`features/intents/components/approvals/ApprovalsList.tsx`,
// `ApprovalsSheet.tsx`): agents' trades over their largest trade, waiting for your Face ID, newest first.
import { IllustratedEmpty } from "@bluechip/ui/bluechip/illustrated-empty"
import { Button } from "@bluechip/ui/components/button"
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle
} from "@bluechip/ui/components/sheet"
import { Icon } from "@bluechip/ui/icons/icon"
import { useState } from "react"
import { ApprovalRequest } from "./ApprovalRequest.tsx"
import { KEEL_PLAN, NIMBUS_BUY, waitingText } from "./examples.ts"

/** Every agent's trade waiting for your Face ID, newest first, or that nothing waits. */
function ApprovalsList({ empty }: { readonly empty: boolean }) {
  if (empty) {
    return (
      <IllustratedEmpty illustration="passkey" size={120} variant="outline" compact title="All clear">
        When an agent's trade needs your OK, it shows up here.
      </IllustratedEmpty>
    )
  }

  return (
    <ul className="grid gap-3">
      <li>
        <ApprovalRequest approval={NIMBUS_BUY} />
      </li>
      <li>
        <ApprovalRequest approval={KEEL_PLAN} />
      </li>
    </ul>
  )
}

/** The top bar's approvals: a quiet icon while nothing waits, a blue count once trades wait; it opens the sheet. */
export function ApprovalsBell({ count }: { readonly count: number }) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <Button
        variant="ghost"
        size="icon-sm"
        className="relative"
        aria-label={count === 0 ? "Approvals, nothing to approve" : `Approvals, ${count} to approve`}
        onClick={() => setOpen(true)}
      >
        <Icon name="approvals" size={16} />
        {count === 0 ?
          null :
          (
            <span className="absolute -top-1 -right-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-blue px-[5px] text-caption-sm font-semibold text-white tabular-nums ring-2 ring-canvas">
              {count > 99 ? "99+" : count}
            </span>
          )}
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="w-[min(760px,92vw)]">
          <SheetHeader>
            <SheetTitle>Approvals</SheetTitle>
            <SheetDescription>{waitingText(count)}</SheetDescription>
          </SheetHeader>
          <SheetBody>
            <ApprovalsList empty={count === 0} />
          </SheetBody>
          <SheetFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>Close</Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </>
  )
}
