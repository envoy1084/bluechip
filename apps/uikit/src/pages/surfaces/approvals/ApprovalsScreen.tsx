// The approvals page and sheet (`features/intents/screens/ApprovalsScreen.tsx`, `components/approvals/ApprovalsList.tsx`,
// `ApprovalsSheet.tsx`): agents' trades over their largest trade, waiting for your Face ID, newest first.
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
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Icon } from "@bluechip/ui/icons/icon"
import { useState } from "react"
import { AppScreen, IllustratedEmpty, LoadProblem } from "../agents/frame.tsx"
import { type ApprovalFlow, ApprovalRequest } from "./ApprovalRequest.tsx"
import { KEEL_PLAN, NIMBUS_BUY, waitingText } from "./examples.ts"

/** The list's state: waiting trades, one just approved or declined, or loading, failed or all clear. */
export type ApprovalsState = "waiting" | "approved" | "declined" | "loading" | "error" | "empty"

/** Every agent's trade waiting for your Face ID, newest first, or its loading, failed or clear state. */
export function ApprovalsList({ state }: { readonly state: ApprovalsState }) {
  switch (state) {
    case "loading":
      return (
        <div aria-busy className="grid gap-3">
          <SkeletonBlock className="h-[150px] w-full rounded-lg" />
        </div>
      )
    case "error":
      return <LoadProblem what="your approvals" size="sm" />
    case "empty":
      return (
        <IllustratedEmpty illustration="passkey" size={120} variant="outline" compact title="All clear">
          When an agent's trade needs your approval, it shows up here.
        </IllustratedEmpty>
      )
    case "waiting":
    case "approved":
    case "declined": {
      const flow: ApprovalFlow = state === "approved" ? "filled" : state === "declined" ? "declined" : "waiting"
      return (
        <ul className="grid gap-3">
          <li>
            <ApprovalRequest key={state} approval={NIMBUS_BUY} flow={flow} />
          </li>
          <li>
            <ApprovalRequest approval={KEEL_PLAN} />
          </li>
        </ul>
      )
    }
  }
}

const countOf = (state: ApprovalsState) => state === "empty" ? 0 : state === "waiting" ? 2 : 1

/** The approvals page: its count under the title, then the list. */
export function ApprovalsScreen(
  { state, phone = false }: { readonly state: ApprovalsState; readonly phone?: boolean }
) {
  return (
    <AppScreen title="Approvals" sub={waitingText(countOf(state))} phone={phone}>
      <section aria-label="Waiting for you" className="grid gap-2.5">
        <ApprovalsList state={state} />
      </section>
    </AppScreen>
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
            <ApprovalsList state={count === 0 ? "empty" : "waiting"} />
          </SheetBody>
          <SheetFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>Open the approvals page</Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </>
  )
}
