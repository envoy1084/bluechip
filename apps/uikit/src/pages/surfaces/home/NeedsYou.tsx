// "Needs you" on home (`features/home/components/NeedsYou.tsx`): one line each with its way to act.
import { Button } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { PageSection } from "@bluechip/ui/layout/page-section"
import { cn } from "@bluechip/ui/lib/cn"
import { opens } from "../money/opens.ts"
import type { Need, Tone } from "./examples.ts"

const TONES: Readonly<Record<Tone, string>> = {
  urgent: "bg-loss-wash text-loss shadow-[inset_0_0_0_1px_var(--color-loss-line)]",
  warn: "bg-warn-wash text-warn shadow-[inset_0_0_0_1px_var(--color-warn-line)]",
  info: "surface-well text-g-600"
}

/** What needs you, the most pressing first; nothing at all when nothing does. */
export function NeedsYou({ needs }: { readonly needs: ReadonlyArray<Need> }) {
  if (needs.length === 0) return null

  return (
    <PageSection title="Needs you">
      <ul className="overflow-hidden rounded-lg bg-white shadow-e2">
        {needs.map((need) => (
          <li
            key={need.key}
            className="flex flex-wrap items-center gap-x-3.5 gap-y-2.5 border-b border-g-100 px-4 py-3.5 last:border-b-0"
          >
            <span className="flex min-w-0 flex-[1_1_240px] items-start gap-3">
              <span
                aria-hidden
                className={cn("mt-0.5 grid size-8 shrink-0 place-items-center rounded-[10px]", TONES[need.tone])}
              >
                <Icon name={need.icon} size={16} />
              </span>
              <span className="grid min-w-0 gap-0.5">
                <b className="text-body-sm font-semibold text-pretty">{need.title}</b>
                <span className="text-label-sm text-pretty text-g-600">{need.detail}</span>
              </span>
            </span>
            <span className="ml-auto shrink-0">
              <Button
                variant={need.tone === "info" ? "ghost" : "secondary"}
                size="sm"
                onClick={opens(need.opens)}
              >
                {need.actionLabel}
              </Button>
            </span>
          </li>
        ))}
      </ul>
    </PageSection>
  )
}
