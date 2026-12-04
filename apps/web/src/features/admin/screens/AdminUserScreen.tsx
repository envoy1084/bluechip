import type { UserId } from "@bluechip/domain/Ids"
import { AddressChip } from "@bluechip/ui/bluechip/address-chip"
import { CopyButton } from "@bluechip/ui/bluechip/copy-button"
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { PlanCard } from "@bluechip/ui/bluechip/plan-card"
import { UsageList } from "@bluechip/ui/bluechip/usage-list"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { formatDate } from "@bluechip/ui/lib/format"
import { useAtomRefresh, useAtomValue } from "@effect/atom-react/Hooks"
import * as DateTime from "effect/DateTime"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { localTimeZone } from "../../../lib/localTime.ts"
import { adminUsageAtom, adminUsersAtom } from "../atoms/admin.ts"
import { AdminPageTitle } from "../components/AdminFrame.tsx"
import { AuditTrail } from "../components/AuditTrail.tsx"
import { NameModeration } from "../components/NameModeration.tsx"
import { OverrideForm } from "../components/OverrideForm.tsx"
import { OverridesTable } from "../components/OverridesTable.tsx"
import { PlanSection } from "../components/PlanSection.tsx"
import { useAdminRole } from "../hooks/useAdminRole.ts"
import { userName } from "../model/userText.ts"

/** Who the user is: their name, id to copy, account and when they joined. */
function UserTitle({ userId }: Readonly<{ userId: UserId }>) {
  const found = useAtomValue(adminUsersAtom(JSON.stringify({ q: userId, pageToken: null })))
  const user = AsyncResult.isSuccess(found) ? found.value.items[0] : undefined

  if (!AsyncResult.isSuccess(found)) {
    return (
      <div className="grid gap-1.5">
        <SkeletonBlock className="h-6 w-48" />
        <SkeletonBlock className="h-4 w-72" />
      </div>
    )
  }

  return (
    <AdminPageTitle
      title={user === undefined ? "No such user" : userName(user)}
      sub={
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className="inline-flex min-w-0 items-center gap-1">
            <code className="truncate">{userId}</code>
            <CopyButton text={userId} what="their id" />
          </span>
          {user?.address == null ? null : <AddressChip address={user.address} />}
          {user === undefined ?
            null :
            (
              <span>
                Joined {formatDate(DateTime.toDateUtc(user.createdAt), { timeZone: localTimeZone(), time: false })}
              </span>
            )}
        </span>
      }
    />
  )
}

/**
 * One user: their plan and usage, their overrides and a way to set one, removing their bio or name, and their audit
 * log behind a reason.
 */
export function AdminUserScreen({ userId }: Readonly<{ userId: UserId }>) {
  const usage = useAtomValue(adminUsageAtom(userId))
  const refresh = useAtomRefresh(adminUsageAtom(userId))
  const role = useAdminRole()

  const body = () => {
    if (AsyncResult.isSuccess(usage)) {
      return (
        <>
          <PlanSection userId={userId} usage={usage.value} role={role} />
          <OverridesTable overrides={usage.value.overrides} role={role} />
          <OverrideForm userId={userId} usage={usage.value} role={role} />
          <NameModeration userId={userId} role={role} />
        </>
      )
    }
    if (AsyncResult.isFailure(usage)) {
      return <LoadProblem what="their plan and usage" onRetry={refresh} />
    }
    return (
      <div className="grid gap-[18px] lg:grid-cols-2">
        <PlanCard state="loading" whose="Their plan" name="" includes={[]} />
        <UsageList state="loading" aria-label="Their usage" items={[]} />
      </div>
    )
  }

  return (
    <>
      <UserTitle userId={userId} />
      {body()}
      <AuditTrail userId={userId} />
    </>
  )
}
