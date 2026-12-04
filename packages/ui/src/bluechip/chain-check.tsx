import type { ReactNode } from "react"
import { SkeletonBlock } from "../components/skeleton.tsx"
import { Icon } from "../icons/icon.tsx"
import { cn } from "../lib/cn.ts"
import { CopyButton } from "./copy-button.tsx"

/** The check's verdict: everything matches Base, a value doesn't, or the chain couldn't be read. */
export type ChainCheckVerdict = "verified" | "mismatch" | "unreadable"

/** One value the check compared: its name, the value (shortened to fit), what it is, and where to read it. */
export interface ChainCheckRow {
  readonly label: string
  readonly value: string
  /** One short line on what it is: "The agent's own key. It holds nothing." */
  readonly hint?: string
  /** Its page on the block explorer. */
  readonly href?: string
  /** The value that disagreed with the chain. */
  readonly mismatch?: boolean
}

export interface ChainCheckProps {
  readonly verdict?: ChainCheckVerdict
  /** What the verdict means, in a sentence. */
  readonly summary?: ReactNode
  readonly rows?: ReadonlyArray<ChainCheckRow>
  /** Under the rows: how the check works, and where to read more. */
  readonly children?: ReactNode
  /** `loading` while the check runs. */
  readonly state?: "ready" | "loading"
  readonly className?: string
}

const NO_ROWS: ReadonlyArray<ChainCheckRow> = []

const VERDICTS: Readonly<
  Record<
    ChainCheckVerdict,
    { readonly title: string; readonly icon: "check-circle" | "warning"; readonly tone: string }
  >
> = {
  verified: {
    title: "Checked on chain",
    icon: "check-circle",
    tone: "bg-gain-wash text-gain shadow-[inset_0_0_0_1px_var(--color-gain-line)]"
  },
  mismatch: {
    title: "Doesn't match the chain",
    icon: "warning",
    tone: "bg-loss-wash text-loss shadow-[inset_0_0_0_1px_var(--color-loss-line)]"
  },
  unreadable: {
    title: "Couldn't check just now",
    icon: "warning",
    tone: "bg-warn-wash text-warn shadow-[inset_0_0_0_1px_var(--color-warn-line)]"
  }
}

/** A long hex value by its ends: `0x7a3F…9d4B`. */
const shortHex = (value: string): string => value.length <= 14 ? value : `${value.slice(0, 8)}…${value.slice(-6)}`

/**
 * What a check against the chain found: nothing to say while everything matches (the section's title says it), a short
 * notice when a value doesn't or the chain couldn't be read; then each value it compared as a tile, shortened with
 * Copy and a link to read it on the block explorer, and anything the caller adds.
 */
export function ChainCheck(
  { verdict = "unreadable", summary, rows = NO_ROWS, children, state = "ready", className }: ChainCheckProps
) {
  if (state === "loading") {
    return (
      <section data-slot="chain-check" data-state="loading" aria-busy className={cn("grid gap-3", className)}>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {[0, 1, 2, 3].map((index) => <SkeletonBlock key={index} className="h-[74px] w-full rounded-lg" />)}
        </div>
      </section>
    )
  }

  const look = VERDICTS[verdict]

  return (
    <section data-slot="chain-check" data-verdict={verdict} className={cn("grid gap-3", className)}>
      {verdict === "verified" ?
        null :
        (
          <output className={cn("flex items-start gap-2.5 rounded-lg px-3.5 py-3", look.tone)}>
            <Icon name={look.icon} size={16} className="mt-0.5 shrink-0" />
            <span className="grid gap-0.5">
              <b className="text-label font-semibold">{look.title}</b>
              {summary === undefined ? null : <span className="text-label-sm text-pretty text-g-700">{summary}</span>}
            </span>
          </output>
        )}

      {rows.length === 0 ? null : (
        <dl className="grid gap-2.5 sm:grid-cols-2">
          {rows.map((row) => (
            <div
              key={row.label}
              data-mismatch={row.mismatch || undefined}
              className={cn(
                "grid content-start gap-1 rounded-lg bg-white px-4 py-3 shadow-e1",
                row.mismatch && "shadow-[inset_0_0_0_1px_var(--color-loss-line)]"
              )}
            >
              <dt className="flex items-baseline justify-between gap-2">
                <span className="text-label-sm font-semibold text-ink">{row.label}</span>
                {row.hint === undefined ? null : <span className="truncate text-caption text-g-500">{row.hint}</span>}
              </dt>
              <dd className="m-0 flex min-w-0 items-center gap-1">
                {row.mismatch
                  ? <Icon name="warning" size={14} className="shrink-0 text-loss" aria-label="Doesn't match" />
                  : null}
                <span
                  title={row.value}
                  className={cn("min-w-0 truncate font-mono text-label", row.mismatch ? "text-loss" : "text-g-800")}
                >
                  {shortHex(row.value)}
                </span>
                <span className="ml-auto flex shrink-0 items-center">
                  <CopyButton text={row.value} what={row.label.toLowerCase()} />
                  {row.href === undefined ? null : (
                    <a
                      href={row.href}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`${row.label} on Basescan`}
                      title="Read it on Basescan"
                      className="grid size-6 shrink-0 place-items-center rounded-full text-g-500 transition-colors duration-fast ease-brand hover:bg-g-100 hover:text-ink focus-visible:outline-2 focus-visible:outline-blue"
                    >
                      <Icon name="external" size={12} />
                    </a>
                  )}
                </span>
              </dd>
            </div>
          ))}
        </dl>
      )}

      {children}
    </section>
  )
}
