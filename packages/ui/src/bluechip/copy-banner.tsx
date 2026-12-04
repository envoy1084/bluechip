import { Icon } from "../icons/icon.tsx"
import { cn } from "../lib/cn.ts"
import { EnsName } from "./ens-name.tsx"

export interface CopyBannerProps {
  /** The agent it copies: `momentum.alice.bchip.eth`. */
  readonly from: string
  /** What copying changed, each in a sentence: "Same rules, on the latest rules engine". */
  readonly changes?: ReadonlyArray<string>
  readonly className?: string
}

const NONE: ReadonlyArray<string> = []

/**
 * Atop the review of a copy: which public agent it copies, that its rules were checked on chain, and each change
 * copying made to fit them here. The copy is a lock of your own.
 */
export function CopyBanner({ from, changes = NONE, className }: CopyBannerProps) {
  return (
    <section
      data-slot="copy-banner"
      aria-label="Copied agent"
      className={cn(
        "grid gap-2 rounded-lg bg-blue-50 px-4 py-3.5 text-label text-g-700 shadow-[inset_0_0_0_1px_var(--color-blue-100)]",
        className
      )}
    >
      <p className="flex max-w-full min-w-0 flex-wrap items-baseline gap-x-1">
        <Icon name="copy" size={14} className="shrink-0 self-center text-blue" />
        <span className="shrink-0">Copied from</span>
        <span className="flex max-w-full min-w-0 items-baseline">
          <EnsName name={from} className="font-semibold text-ink" />
          <span className="shrink-0">, its rules checked on chain</span>
        </span>
      </p>
      {changes.length === 0 ? null : (
        <ul className="grid gap-1 pl-5">
          {changes.map((change) => <li key={change} className="list-disc text-pretty">{change}</li>)}
        </ul>
      )}
    </section>
  )
}
