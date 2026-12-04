import { accountArtSeed, avatarSvg, headerSvg } from "@bluechip/domain/art/Art"
import type { UserId } from "@bluechip/domain/Ids"
import { AddressChip } from "@bluechip/ui/bluechip/address-chip"
import { CopyButton } from "@bluechip/ui/bluechip/copy-button"
import { FilterTabs } from "@bluechip/ui/bluechip/filter-tabs"
import { IllustratedEmpty } from "@bluechip/ui/bluechip/illustrated-empty"
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { PlanCard } from "@bluechip/ui/bluechip/plan-card"
import { ProfileHeader } from "@bluechip/ui/bluechip/profile-header"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { UsageList } from "@bluechip/ui/bluechip/usage-list"
import { Illustration, type IllustrationName } from "@bluechip/ui/illustrations/illustration"
import { formatDate } from "@bluechip/ui/lib/format"
import { useAtomRefresh, useAtomValue } from "@effect/atom-react/Hooks"
import * as DateTime from "effect/DateTime"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { type ReactNode, useState } from "react"
import { localTimeZone } from "../../../lib/localTime.ts"
import { planLabel } from "../../../lib/usageWords.ts"
import { adminUsageAtom, adminUsersAtom } from "../atoms/admin.ts"
import { AdminPage } from "../components/AdminFrame.tsx"
import { AuditTrail } from "../components/AuditTrail.tsx"
import { NameModeration } from "../components/NameModeration.tsx"
import { OverrideForm } from "../components/OverrideForm.tsx"
import { OverridesTable } from "../components/OverridesTable.tsx"
import { PlanSection } from "../components/PlanSection.tsx"
import { useAdminRole } from "../hooks/useAdminRole.ts"
import { userName } from "../model/userText.ts"

const svgUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`

type Tab = "plan" | "overrides" | "name" | "audit"

const TABS: ReadonlyArray<{ readonly value: Tab; readonly label: string }> = [
  { value: "plan", label: "Plan and usage" },
  { value: "overrides", label: "Overrides" },
  { value: "name", label: "Name" },
  { value: "audit", label: "Audit log" }
]

/** Who the user is, as their profile would show them: their header and butterfly, name, id, account and when they joined. */
function UserHeader({ userId, plan }: Readonly<{ userId: UserId; plan: string | null }>) {
  const found = useAtomValue(adminUsersAtom(JSON.stringify({ q: userId, pageToken: null })))
  const user = AsyncResult.isSuccess(found) ? found.value.items[0] : undefined

  if (!AsyncResult.isSuccess(found)) return <ProfileHeader state="loading" />
  if (user === undefined) {
    return (
      <IllustratedEmpty illustration="magnifier" title="No such user">
        Nobody has this id. Find them by their name or address instead.
      </IllustratedEmpty>
    )
  }

  const seed = user.address === null ? userId : accountArtSeed(user.address)
  return (
    <ProfileHeader
      header={svgUrl(headerSvg(seed))}
      avatar={svgUrl(avatarSvg(seed))}
      title={userName(user)}
      subtitle={
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          {user.address === null ? <span>No account yet</span> : <AddressChip address={user.address} />}
          <span className="inline-flex min-w-0 items-center gap-1">
            <code className="truncate text-label-sm">{userId}</code>
            <CopyButton text={userId} what="their id" />
          </span>
          <span>
            Joined {formatDate(DateTime.toDateUtc(user.createdAt), { timeZone: localTimeZone(), time: false })}
          </span>
        </span>
      }
      aside={plan === null ? undefined : <StatusPill tone="info">{plan}</StatusPill>}
    />
  )
}

/** One part of the page: its illustration, title and what it's for, then what it holds. */
function Panel(
  { illustration, title, description, children }: Readonly<{
    illustration: IllustrationName
    title: string
    description: string
    children: ReactNode
  }>
) {
  return (
    <section aria-label={title} className="grid gap-4">
      <div className="flex items-center gap-3.5 px-0.5">
        <Illustration name={illustration} size={44} className="shrink-0" />
        <div className="grid min-w-0 gap-0.5">
          <h2 className="text-[17px] font-semibold tracking-[-0.02em]">{title}</h2>
          <p className="text-label-sm text-pretty text-g-500">{description}</p>
        </div>
      </div>
      {children}
    </section>
  )
}

/**
 * One user, as a dossier: who they are up top, then one part at a time: their plan and what they've used of it, the
 * overrides on top and setting one, their name (removing a bio or the name), and their audit log behind a reason.
 */
export function AdminUserScreen({ userId }: Readonly<{ userId: UserId }>) {
  const usage = useAtomValue(adminUsageAtom(userId))
  const refresh = useAtomRefresh(adminUsageAtom(userId))
  const role = useAdminRole()
  const title = useUserTitle(userId)
  const [tab, setTab] = useState<Tab>("plan")
  const read = AsyncResult.isSuccess(usage) ? usage.value : null

  const needsUsage = (render: (value: NonNullable<typeof read>) => ReactNode) =>
    read !== null ? render(read) : AsyncResult.isFailure(usage) ?
      <LoadProblem what="their plan and usage" onRetry={refresh} /> :
      (
        <div className="grid gap-[18px] lg:grid-cols-2">
          <PlanCard state="loading" whose="Their plan" name="" includes={[]} />
          <UsageList state="loading" aria-label="Their usage" items={[]} />
        </div>
      )

  return (
    <AdminPage title={title} icon="user" sub="Their plan, usage, name and history.">
      <UserHeader userId={userId} plan={read === null ? null : planLabel(read.plan)} />
      <FilterTabs label="Their pages" value={tab} options={TABS} onChange={setTab} className="justify-self-start" />

      {tab === "plan" ?
        (
          <Panel
            illustration="tally"
            title="Plan and usage"
            description="What their plan gives them, with overrides on top, and what they've used of it."
          >
            {needsUsage((value) => <PlanSection userId={userId} usage={value} role={role} />)}
          </Panel>
        ) :
        null}
      {tab === "overrides" ?
        (
          <Panel
            illustration="key"
            title="Overrides"
            description="A different value for one of their limits, with why, until a day or until removed."
          >
            {needsUsage((value) => (
              <>
                <OverridesTable overrides={value.overrides} role={role} />
                <OverrideForm userId={userId} usage={value} role={role} />
              </>
            ))}
          </Panel>
        ) :
        null}
      {tab === "name" ?
        (
          <Panel
            illustration="certificate"
            title="Their name"
            description="For abuse: clear their public profile's bio, or delete their name so anyone may claim it."
          >
            <NameModeration userId={userId} role={role} />
          </Panel>
        ) :
        null}
      {tab === "audit" ?
        (
          <Panel
            illustration="magnifier"
            title="Audit log"
            description="Everything done for them. Opening it is written to their log, with your reason."
          >
            <AuditTrail userId={userId} />
          </Panel>
        ) :
        null}
    </AdminPage>
  )
}

/** The page's title: their name once read. */
function useUserTitle(userId: UserId): string {
  const found = useAtomValue(adminUsersAtom(JSON.stringify({ q: userId, pageToken: null })))
  const user = AsyncResult.isSuccess(found) ? found.value.items[0] : undefined
  return user === undefined ? "User" : userName(user)
}
