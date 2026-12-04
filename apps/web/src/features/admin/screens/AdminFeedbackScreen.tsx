import type { Feedback, FeedbackSource, FeedbackStatus } from "@bluechip/domain/feedback/Feedback"
import { FilterTabs } from "@bluechip/ui/bluechip/filter-tabs"
import { IllustratedEmpty } from "@bluechip/ui/bluechip/illustrated-empty"
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { Button } from "@bluechip/ui/components/button"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { toast } from "@bluechip/ui/components/toast"
import { Icon } from "@bluechip/ui/icons/icon"
import { formatDate } from "@bluechip/ui/lib/format"
import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react/Hooks"
import { Link } from "@tanstack/react-router"
import * as DateTime from "effect/DateTime"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { useState } from "react"
import { localTimeZone } from "../../../lib/localTime.ts"
import { adminFeedbackAtom, feedbackChanged, setFeedbackStatusAtom } from "../atoms/admin.ts"
import { AdminPage } from "../components/AdminFrame.tsx"
import { SupportNote } from "../components/SupportNote.tsx"
import { useAdminRole } from "../hooks/useAdminRole.ts"
import { changeBlocked } from "../model/adminAccess.ts"
import { aboutLines, emptyFeedbackText, KIND_LABELS, SOURCE_LABELS, STATUS_LABELS } from "../model/feedbackText.ts"

type StatusFilter = FeedbackStatus | "all"
type SourceFilter = FeedbackSource | "all"

const STATUSES: ReadonlyArray<{ readonly value: StatusFilter; readonly label: string }> = [
  { value: "new", label: "New" },
  { value: "seen", label: "Seen" },
  { value: "resolved", label: "Resolved" },
  { value: "all", label: "All" }
]

const SOURCES: ReadonlyArray<{ readonly value: SourceFilter; readonly label: string }> = [
  { value: "all", label: "Everyone" },
  { value: "user", label: "Users" },
  { value: "assistant", label: "The assistant" },
  { value: "automatic", label: "bluechip" }
]

const STATUS_TONE = { new: "pending", seen: "neutral", resolved: "positive" } as const

const SOURCE_ICONS = { user: "user", assistant: "chat", automatic: "zap" } as const

/** One piece of feedback: who told it and what, what it was about, and moving it on (admins only). */
function FeedbackItem({ feedback, canChange }: Readonly<{ feedback: Feedback; canChange: boolean }>) {
  const setStatus = useAtomSet(setFeedbackStatusAtom, { mode: "promise" })
  const [moving, setMoving] = useState<FeedbackStatus | null>(null)
  const timeZone = localTimeZone()

  const move = (status: FeedbackStatus) => {
    setMoving(status)
    void setStatus({ params: { id: feedback.id }, payload: { status }, reactivityKeys: feedbackChanged }).then(
      () => undefined,
      () => toast.error("It didn't move", { description: "Try again in a moment." })
    ).finally(() => setMoving(null))
  }

  return (
    <li className="grid gap-3.5 rounded-lg bg-white p-5 shadow-e2">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-g-50 text-g-700 shadow-[inset_0_0_0_1px_var(--color-g-100)]">
          <Icon name={SOURCE_ICONS[feedback.source]} size={16} />
        </span>
        <div className="grid min-w-0 flex-1 gap-0.5">
          <span className="flex flex-wrap items-center gap-2">
            <b className="text-body-sm font-semibold">{KIND_LABELS[feedback.kind]}</b>
            {feedback.rating === null ?
              null :
              (
                <StatusPill tone={feedback.rating === "up" ? "positive" : "negative"}>
                  Thumb {feedback.rating}
                </StatusPill>
              )}
          </span>
          <span className="text-label-sm text-g-500">
            {SOURCE_LABELS[feedback.source]}
            {feedback.surface === "telegram" ? " in Telegram" : ""},{" "}
            {formatDate(DateTime.toDateUtc(feedback.createdAt), { timeZone, time: true })}
          </span>
        </div>
        <StatusPill tone={STATUS_TONE[feedback.status]}>{STATUS_LABELS[feedback.status]}</StatusPill>
      </div>
      {feedback.text === null ? null : <p className="text-[14.5px] whitespace-pre-wrap text-ink">{feedback.text}</p>}
      {feedback.expected === null ?
        null :
        <p className="text-label-sm whitespace-pre-wrap text-g-600">Expected: {feedback.expected}</p>}
      <dl className="grid gap-x-4 gap-y-1 rounded-md px-3.5 py-3 text-caption surface-well sm:grid-cols-[max-content_1fr]">
        <dt className="text-g-500">User</dt>
        <dd className="min-w-0 truncate">
          <Link to="/admin/users/$userId" params={{ userId: feedback.userId }} className="text-blue hover:underline">
            {feedback.userId}
          </Link>
        </dd>
        {aboutLines(feedback).map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-g-500">{label}</dt>
            <dd className="min-w-0 font-mono break-all text-g-700">{value}</dd>
          </div>
        ))}
      </dl>
      {canChange && feedback.status !== "resolved" ?
        (
          <div className="flex justify-end gap-2">
            {feedback.status === "new" ?
              (
                <Button size="sm" variant="secondary" loading={moving === "seen"} onClick={() => move("seen")}>
                  Mark seen
                </Button>
              ) :
              null}
            <Button size="sm" variant="secondary" loading={moving === "resolved"} onClick={() => move("resolved")}>
              Resolve
            </Button>
          </div>
        ) :
        null}
    </li>
  )
}

/**
 * Everyone's feedback, newest first: what users sent from the app or a chat, what the assistant reported, and what
 * bluechip noticed on its own, narrowed by where the team stands with it and who told it. Admins move it on; support
 * reads it.
 */
export function AdminFeedbackScreen() {
  const role = useAdminRole()
  const blocked = changeBlocked(role)
  const [status, setStatus] = useState<StatusFilter>("new")
  const [source, setSource] = useState<SourceFilter>("all")
  const [pageTokens, setPageTokens] = useState<ReadonlyArray<string | null>>([null])
  const keyOf = (pageToken: string | null) =>
    JSON.stringify({
      status: status === "all" ? null : status,
      source: source === "all" ? null : source,
      pageToken
    })

  const pick = (next: () => void) => {
    next()
    setPageTokens([null])
  }

  return (
    <AdminPage
      title="Feedback"
      icon="flag"
      sub="What users, the assistant and bluechip itself reported."
      actions={blocked === null ? undefined : <SupportNote />}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterTabs label="Status" value={status} options={STATUSES} onChange={(next) => pick(() => setStatus(next))} />
        <FilterTabs label="From" value={source} options={SOURCES} onChange={(next) => pick(() => setSource(next))} />
      </div>
      <ul className="grid gap-3" aria-label="Feedback">
        {pageTokens.map((pageToken, index) => (
          <FeedbackPage
            key={keyOf(pageToken)}
            atomKey={keyOf(pageToken)}
            empty={emptyFeedbackText(status, source)}
            first={index === 0}
            last={index === pageTokens.length - 1}
            canChange={blocked === null}
            onMore={(next) => setPageTokens([...pageTokens, next])}
          />
        ))}
      </ul>
    </AdminPage>
  )
}

/** One page of the list, with Show more after the last page loaded when there's another. */
function FeedbackPage(
  { atomKey, empty, first, last, canChange, onMore }: Readonly<{
    atomKey: string
    empty: { readonly title: string; readonly description: string }
    first: boolean
    last: boolean
    canChange: boolean
    onMore: (pageToken: string) => void
  }>
) {
  const page = useAtomValue(adminFeedbackAtom(atomKey))
  const refresh = useAtomRefresh(adminFeedbackAtom(atomKey))

  if (AsyncResult.isFailure(page)) return <LoadProblem what="the feedback" onRetry={refresh} />
  if (!AsyncResult.isSuccess(page)) {
    return (
      <li aria-busy className="grid gap-3 rounded-lg bg-white p-5 shadow-e2">
        <SkeletonBlock className="h-5 w-1/3" />
        <SkeletonBlock className="h-12 w-full" />
      </li>
    )
  }
  if (first && page.value.items.length === 0) {
    return (
      <li>
        <IllustratedEmpty illustration="notebook" size={110} compact title={empty.title}>
          {empty.description}
        </IllustratedEmpty>
      </li>
    )
  }

  const next = page.value.nextPageToken
  return (
    <>
      {page.value.items.map((feedback) => <FeedbackItem key={feedback.id} feedback={feedback} canChange={canChange} />)}
      {last && next !== null ?
        (
          <li className="flex justify-center">
            <Button variant="ghost" onClick={() => onMore(next)}>Show more</Button>
          </li>
        ) :
        null}
    </>
  )
}
