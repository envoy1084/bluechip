import { useAtomValue } from "@effect/atom-react/Hooks"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { approvalsAtom } from "../../../atoms/approvals.ts"
import { AppPage } from "../../../components/layout/AppPage.tsx"
import { ApprovalsList } from "../components/approvals/ApprovalsList.tsx"
import { waitingText } from "../model/intentText.ts"

/** Agents' trades over their largest trade, waiting for your Face ID; A and D approve or decline the newest. */
export function ApprovalsScreen() {
  const approvals = useAtomValue(approvalsAtom)
  // Counted only once read: while they load, or if they can't be, "nothing waits" would be wrong.
  const sub = AsyncResult.isSuccess(approvals) ? waitingText(approvals.value.length) : undefined

  return (
    <AppPage title="Approvals" {...(sub === undefined ? {} : { sub })}>
      <section aria-label="Waiting for you" className="grid gap-2.5">
        <ApprovalsList shortcuts />
      </section>
    </AppPage>
  )
}
