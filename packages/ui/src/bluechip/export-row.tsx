import type { ComponentProps } from "react"
import { Button, ButtonLink } from "../components/button.tsx"
import { SkeletonBlock } from "../components/skeleton.tsx"
import { Icon } from "../icons/icon.tsx"
import { cn } from "../lib/cn.ts"
import { StatusPill } from "./status-pill.tsx"

/**
 * What an export holds: your trades, your transfers in and out, your realised profit and loss for a tax year, or your
 * audit log.
 *
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export type ExportKind = "trades" | "transfers" | "realisedPnl" | "audit"

/**
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export type ExportFormat = "csv" | "json"

/**
 * Where an export stands: being built, ready to download until its link runs out, or not built.
 *
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export type ExportStatus = "building" | "ready" | "failed"

/**
 * One export you asked for.
 *
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export interface ExportRowReadyProps extends Omit<ComponentProps<"div">, "children"> {
  readonly state?: "ready"
  readonly kind: ExportKind
  readonly format: ExportFormat
  /** For realised profit and loss: the tax year. */
  readonly taxYear?: number
  readonly status: ExportStatus
  /** When you asked for it, in the reader's time as it reads mid-sentence: "today at 9:41", "on 30 November". */
  readonly requestedAt: string
  /** The file's link, while it's ready. */
  readonly href?: string
  /** The day its link runs out, in the reader's time: "7 December". */
  readonly expiresOn?: string
  /** The way to ask again, when it failed or its link ran out. */
  readonly onRetry?: () => void
}

/**
 * An export's shape while the list loads.
 *
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export interface ExportRowLoadingProps {
  readonly state: "loading"
  readonly className?: string
}

/**
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export type ExportRowProps = ExportRowReadyProps | ExportRowLoadingProps

const KIND: Readonly<Record<ExportKind, string>> = {
  trades: "Trades",
  transfers: "Money in and out",
  realisedPnl: "Realised profit and loss",
  audit: "Audit log"
}

/**
 * One export on the exports page: what it holds and its format, and where it stands. Building, it says so; ready, it
 * links to the file until the day its link runs out; failed, it offers to try again.
 *
 * **Example** (A ready CSV of trades)
 *
 * ```tsx
 * import { ExportRow } from "@bluechip/ui/bluechip/export-row"
 *
 * <ExportRow kind="trades" format="csv" status="ready" requestedAt="today at 9:41" href={url} expiresOn="7 December" />
 * ```
 *
 * @since 0.0.0
 * @category components
 * @stability unstable
 */
export function ExportRow(props: ExportRowProps) {
  if (props.state === "loading") {
    return (
      <div
        data-slot="export-row"
        aria-busy
        aria-label="Loading an export"
        className={cn("flex items-center justify-between gap-3 py-3", props.className)}
      >
        <div className="grid flex-1 gap-1.5">
          <SkeletonBlock className="w-2/5" />
          <SkeletonBlock className="h-3 w-1/4" />
        </div>
        <SkeletonBlock className="h-[30px] w-24 rounded-sm" />
      </div>
    )
  }

  const {
    state: _state,
    kind,
    format,
    taxYear,
    status,
    requestedAt,
    href,
    expiresOn,
    onRetry,
    className,
    ...rest
  } = props
  const title = kind === "realisedPnl" && taxYear !== undefined ? `${KIND[kind]} for ${taxYear}` : KIND[kind]
  const file = format === "csv" ? "CSV" : "JSON"

  return (
    <div
      data-slot="export-row"
      data-status={status}
      className={cn("flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-3", className)}
      {...rest}
    >
      <span className="grid min-w-0 gap-0.5">
        <span className="text-label font-semibold">
          {title}, {file}
        </span>
        <span className="text-label-sm text-g-500">
          {status === "ready" && expiresOn !== undefined ?
            `Asked for ${requestedAt}, ready until ${expiresOn}` :
            `Asked for ${requestedAt}`}
        </span>
      </span>
      {status === "building" ?
        <StatusPill tone="pending" dot="live">Building</StatusPill> :
        status === "failed" ?
        (
          <span className="flex items-center gap-2">
            <StatusPill tone="negative" icon="error">Didn't build</StatusPill>
            {onRetry === undefined ? null : <Button variant="secondary" size="sm" onClick={onRetry}>Try again</Button>}
          </span>
        ) :
        href === undefined ?
        (
          <span className="flex items-center gap-2">
            <StatusPill tone="neutral">Link ran out</StatusPill>
            {onRetry === undefined ? null : <Button variant="secondary" size="sm" onClick={onRetry}>Ask again</Button>}
          </span>
        ) :
        (
          <ButtonLink variant="secondary" size="sm" href={href} download aria-label={`Download ${title}, ${file}`}>
            <Icon name="download" size={14} />Download
          </ButtonLink>
        )}
    </div>
  )
}
