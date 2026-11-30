// A starting point for a new agent (`features/agents/components/new/TemplateStep.tsx`) as a radio card.
import { RadioCard } from "@bluechip/ui/components/radio-group"
import { Illustration } from "@bluechip/ui/illustrations/illustration"
import { useId } from "react"
import type { Origin } from "./examples.ts"

/** One starting point as a card: its picture, title, how it trades and what it does. */
export function TemplateCard({ origin }: { readonly origin: Origin }) {
  const id = useId()
  return (
    <RadioCard value={origin.value} aria-label={origin.title} aria-describedby={id} className="min-w-0 gap-3.5">
      <span
        aria-hidden
        className="grid size-14 shrink-0 place-items-center rounded-[14px] bg-[linear-gradient(180deg,#f7f8fa,#eef0f3)] shadow-[inset_0_0_0_1px_rgba(10,11,13,.05)] group-data-checked/radio-card:bg-[linear-gradient(180deg,#eef1ff,#e3e8ff)]"
      >
        <Illustration name={origin.illustration} size={40} />
      </span>
      <span className="grid min-w-0 flex-1 justify-items-start gap-1">
        <span className="flex flex-wrap items-baseline gap-x-2">
          <b className="text-body-sm font-semibold">{origin.title}</b>
          <span className="text-caption font-medium text-g-500">{origin.tag}</span>
        </span>
        <span id={id} className="text-label text-g-500">{origin.summary}</span>
      </span>
    </RadioCard>
  )
}
