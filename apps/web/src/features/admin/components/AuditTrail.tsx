import type { AuditEntry } from "@bluechip/domain/audit/Audit"
import type { UserId } from "@bluechip/domain/Ids"
import { AdminReasonField } from "@bluechip/ui/bluechip/admin-reason-field"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { Alert, AlertDescription } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import { Form } from "@bluechip/ui/components/field"
import { Icon } from "@bluechip/ui/icons/icon"
import { formatDate } from "@bluechip/ui/lib/format"
import { useAtomSet } from "@effect/atom-react/Hooks"
import { useForm } from "@tanstack/react-form"
import { useVirtualizer } from "@tanstack/react-virtual"
import * as DateTime from "effect/DateTime"
import { useRef, useState } from "react"
import { useFieldErrors } from "../../../hooks/useFieldErrors.ts"
import { localTimeZone } from "../../../lib/localTime.ts"
import { adminAuditAtom } from "../atoms/admin.ts"
import { reasonProblem } from "../model/adminReason.ts"

/** One entry as written: when, who (and which of them), the action and its summary, how it ended and why. */
function TrailRow({ entry, timeZone }: Readonly<{ entry: AuditEntry; timeZone: string }>) {
  return (
    <div className="grid gap-1 border-b border-g-100 px-5 py-3 md:grid-cols-[150px_150px_minmax(0,1fr)] md:gap-4">
      <span className="text-label-sm text-g-500 tabular-nums">
        {formatDate(DateTime.toDateUtc(entry.at), { timeZone })}
      </span>
      <span className="grid min-w-0 text-label-sm">
        <span className="font-[550] text-g-700">{entry.actor}</span>
        {entry.actorId === null ? null : <code className="truncate text-caption text-g-500">{entry.actorId}</code>}
      </span>
      <span className="grid min-w-0 gap-1">
        <span className="flex flex-wrap items-center gap-2">
          <code className="text-label-sm font-semibold text-ink">{entry.action}</code>
          {entry.outcome === "allowed" ?
            null :
            <StatusPill tone="negative">{entry.outcome === "refused" ? "Refused" : "Failed"}</StatusPill>}
          <span className="text-caption text-g-400">via {entry.via}</span>
        </span>
        <span className="text-label-sm text-g-700">{entry.summary}</span>
        {entry.reason === null ? null : <span className="text-label-sm text-g-500">Reason: {entry.reason}</span>}
      </span>
    </div>
  )
}

/**
 * A user's audit log, as written, behind a reason for looking: each page opened is a look written to their log, so
 * it loads only when asked. Long trails scroll in their card, rendering only the rows in view.
 */
export function AuditTrail({ userId }: Readonly<{ userId: UserId }>) {
  const open = useAtomSet(adminAuditAtom, { mode: "promise" })
  const [entries, setEntries] = useState<ReadonlyArray<AuditEntry> | null>(null)
  const [nextPageToken, setNextPageToken] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const timeZone = localTimeZone()

  const scrollRef = useRef<HTMLDivElement>(null)
  // No React Compiler here, so the virtualizer's unmemoizable functions are fine.
  // oxlint-disable-next-line react/incompatible-library
  const virtualizer = useVirtualizer({
    count: entries?.length ?? 0,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 76,
    overscan: 8
  })

  // Each page is a look, written with the reason given for the first.
  const load = (pageToken: string | null) => {
    setLoading(true)
    setFailed(false)
    return open({
      params: { id: userId },
      query: { reason: form.state.values.reason.trim(), pageSize: 50, ...(pageToken === null ? {} : { pageToken }) }
    }).then(
      (page) => {
        setEntries([...(pageToken === null ? [] : entries ?? []), ...page.items])
        setNextPageToken(page.nextPageToken)
        setLoading(false)
      },
      () => {
        setFailed(true)
        setLoading(false)
      }
    )
  }

  const form = useForm({
    defaultValues: { reason: "" },
    onSubmit: () => load(null)
  })
  const errors = useFieldErrors(form)

  if (entries === null) {
    return (
      <Form
        aria-label="Their audit log"
        className="gap-4 rounded-lg bg-white p-5 shadow-e2"
        errors={errors}
        onFormSubmit={() => void form.handleSubmit()}
      >
        <div className="grid gap-1">
          <h2 className="text-[15px] font-semibold">Their audit log</h2>
          <p className="text-label-sm text-g-500">Everything done for them. Opening it is written to their log.</p>
        </div>
        <form.Field name="reason" validators={{ onSubmit: ({ value }) => reasonProblem(value, "look") ?? undefined }}>
          {(field) => (
            <AdminReasonField
              label="Why are you looking?"
              value={field.state.value}
              onValueChange={field.handleChange}
              placeholder="Checking a refused trade for support #4127"
              description="Written to their audit log as your look."
            />
          )}
        </form.Field>
        {failed ?
          (
            <Alert variant="destructive">
              <AlertDescription>We couldn't open their log. Try again.</AlertDescription>
            </Alert>
          ) :
          null}
        <Button type="submit" variant="secondary" className="justify-self-start" loading={loading}>
          <Icon name="eye" size={14} />Open the audit log
        </Button>
      </Form>
    )
  }

  return (
    <section aria-label="Their audit log" className="grid min-w-0 rounded-lg bg-white shadow-e2">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-g-100 px-5 py-3.5">
        <h2 className="text-[15px] font-semibold">Their audit log</h2>
        <StatusPill tone="info">Your look is in their log</StatusPill>
      </div>
      <div ref={scrollRef} className="max-h-[640px] overflow-y-auto overscroll-contain">
        <div className="relative" style={{ height: virtualizer.getTotalSize() }}>
          {virtualizer.getVirtualItems().map((item) => (
            <div
              key={entries[item.index]!.id}
              data-index={item.index}
              ref={virtualizer.measureElement}
              className="absolute inset-x-0 top-0"
              style={{ transform: `translateY(${item.start}px)` }}
            >
              <TrailRow entry={entries[item.index]!} timeZone={timeZone} />
            </div>
          ))}
        </div>
      </div>
      {failed ?
        (
          <Alert variant="destructive" className="m-4">
            <AlertDescription>We couldn't load older entries. Try again.</AlertDescription>
          </Alert>
        ) :
        null}
      <div className="flex items-center justify-between gap-2 px-5 py-2.5 text-label-sm text-g-500">
        <span className="tabular-nums">
          {entries.length} {entries.length === 1 ? "entry" : "entries"}
          {nextPageToken === null ? "" : " so far"}
        </span>
        {nextPageToken === null ?
          <span>That's the start of their log.</span> :
          (
            <Button variant="ghost" size="sm" loading={loading} onClick={() => void load(nextPageToken)}>
              Show older<Icon name="chevron-down" size={14} />
            </Button>
          )}
      </div>
    </section>
  )
}
