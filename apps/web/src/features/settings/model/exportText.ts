// Your exports as the exports page shows them: each one's row (its link only while it lasts), what you can ask for,
// and why asking didn't work.
import { LimitReached } from "@bluechip/domain/Errors"
import type { Export } from "@bluechip/domain/exports/Export"
import type { ExportRowReadyProps } from "@bluechip/ui/bluechip/export-row"
import { formatDate, formatTime } from "@bluechip/ui/lib/format"
import * as DateTime from "effect/DateTime"
import { dayHeading } from "../../../lib/localTime.ts"

type ExportRowWords = Pick<
  ExportRowReadyProps,
  "kind" | "format" | "taxYear" | "status" | "requestedAt" | "href" | "expiresOn"
>

/** When it was asked for, mid-sentence: "today at 09:41", "yesterday at 18:02", "on Mon 23 Nov". */
const askedAt = (at: DateTime.Utc, now: Date, timeZone: string): string => {
  const date = DateTime.toDateUtc(at)
  const day = dayHeading(at, now, timeZone)
  if (day === "Today" || day === "Yesterday") return `${day.toLowerCase()} at ${formatTime(date, { timeZone })}`
  return `on ${formatDate(date, { timeZone, time: false })}`
}

/**
 * An export's row at `now`: a ready one links to its file until its link runs out, then says so; the day it runs out
 * in the viewer's zone.
 */
export const exportRow = (exported: Export, now: Date, timeZone: string): ExportRowWords => {
  const lasts = exported.expiresAt !== null && DateTime.toEpochMillis(exported.expiresAt) > now.getTime()
  return {
    kind: exported.kind,
    format: exported.format,
    ...(exported.taxYear === null ? {} : { taxYear: exported.taxYear }),
    status: exported.status,
    requestedAt: askedAt(exported.createdAt, now, timeZone),
    ...(exported.status === "ready" && lasts && exported.url !== null ? { href: exported.url } : {}),
    ...(exported.status === "ready" && exported.expiresAt !== null ?
      { expiresOn: formatDate(DateTime.toDateUtc(exported.expiresAt), { timeZone, time: false }) } :
      {})
  }
}

/** What you can export, in the order the form offers them. */
export const EXPORT_KINDS: ReadonlyArray<{ readonly value: Export["kind"]; readonly label: string }> = [
  { value: "trades", label: "Trades, with their costs" },
  { value: "transfers", label: "Money in and out" },
  { value: "realisedPnl", label: "Realised profit and loss" },
  { value: "audit", label: "Audit log" }
]

/** The tax years you can ask realised profit for: this calendar year (UTC) and the two before, newest first. */
export const taxYears = (now: Date): ReadonlyArray<number> => {
  const year = now.getUTCFullYear()
  return [year, year - 1, year - 2]
}

/** Why asking for an export didn't work; `undefined` for the plan's limit, which its own notice says. */
export const exportProblem = (error: unknown): string | undefined =>
  error instanceof LimitReached ? undefined : "We couldn't ask for that export. Nothing was made, so try again."
