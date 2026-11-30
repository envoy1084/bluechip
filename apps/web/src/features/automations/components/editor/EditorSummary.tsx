import type { Settings } from "@bluechip/domain/automations/Settings"
import { Input } from "@bluechip/ui/components/input"
import { Illustration } from "@bluechip/ui/illustrations/illustration"
import { cn } from "@bluechip/ui/lib/cn"
import { Fragment, type ReactNode, useId } from "react"
import type { DraftFields } from "../../model/drafts.ts"
import type { Phrase } from "../../model/phrases.ts"
import { SettingsChips } from "../detail/SettingsChips.tsx"

const MAX_NAME = 60

// Each part of the sentence in its own colour, so its when, its only-if and its then read apart at a glance.
const PART_TONE: Readonly<Record<Phrase["part"], string>> = {
  trigger: "text-blue decoration-blue/40",
  conditions: "text-warn decoration-warn/40",
  action: "text-gain decoration-gain/40"
}

/**
 * What it will do, as you set it: the sentence, each phrase leading to the part it says and the ones just changed
 * marked; its settings as chips; then its name and who trades.
 */
export function EditorSummary(
  { phrases, changed, draft, nameId, namePlaceholder, nameProblem, whoTrades, onName, targetOf, onJump }: Readonly<{
    phrases: ReadonlyArray<Phrase>
    /** The phrases an edit just changed. */
    changed: ReadonlyArray<Phrase>
    draft: Pick<DraftFields, "name" | "trigger"> & { readonly settings: Settings }
    nameId: string
    namePlaceholder: string
    nameProblem: string | undefined
    whoTrades: ReactNode
    onName: (name: string) => void
    /** The id of the part a phrase says. */
    targetOf: (phrase: Phrase) => string
    onJump: (phrase: Phrase) => void
  }>
) {
  const noteId = useId()

  return (
    <section aria-label="What it does" className="grid gap-4 rounded-lg bg-white p-[18px] shadow-e2">
      <div className="grid gap-2">
        <span className="flex items-center gap-2.5">
          <span
            aria-hidden
            className="grid size-8 shrink-0 place-items-center rounded-[10px] bg-[linear-gradient(180deg,#eef1ff,#e3e8ff)] shadow-[inset_0_0_0_1px_var(--color-info-line)]"
          >
            <Illustration name="bolt" size={22} label="" />
          </span>
          <span className="grid">
            <span className="text-caption font-semibold tracking-[.06em] text-blue uppercase">It will</span>
            <span className="text-label-sm text-g-500">Pick any part to change it.</span>
          </span>
        </span>
        <p
          aria-live="polite"
          className="text-[17px] leading-[1.5] font-semibold tracking-[-0.01em] text-pretty text-ink"
        >
          {phrases.map((phrase, index) => (
            <Fragment key={`${phrase.part}-${phrase.index}`}>
              {/* A link, not a button: it stays inline, so a long phrase wraps with the sentence. */}
              <a
                href={`#${targetOf(phrase)}`}
                onClick={(event) => {
                  event.preventDefault()
                  onJump(phrase)
                }}
                className={cn(
                  "-mx-0.5 cursor-pointer rounded-[5px] px-0.5 underline box-decoration-clone decoration-dotted underline-offset-[5px] outline-none",
                  "transition-[background-color,color,text-decoration-color] duration-slow ease-brand",
                  "hover:decoration-solid focus-visible:shadow-[0_0_0_2px_var(--color-blue)]",
                  PART_TONE[phrase.part],
                  changed.includes(phrase) && "bg-blue-100 decoration-solid"
                )}
              >
                {phrase.text}
              </a>
              {index === phrases.length - 1 ? "." : ", "}
            </Fragment>
          ))}
        </p>
        <div className="[&_svg]:text-g-500">
          <SettingsChips automation={draft} />
        </div>
      </div>

      <div className="grid gap-3.5 border-t border-g-100 pt-4">
        <div className="grid gap-1.5">
          <label htmlFor={nameId} className="text-[13.5px] font-medium text-g-700">Name</label>
          <Input
            id={nameId}
            value={draft.name}
            maxLength={MAX_NAME}
            autoComplete="off"
            placeholder={namePlaceholder}
            aria-invalid={nameProblem === undefined ? undefined : true}
            aria-describedby={noteId}
            onChange={(event) => onName(event.currentTarget.value)}
          />
          <p
            id={noteId}
            className={cn("text-label-sm text-g-500", nameProblem !== undefined && "font-medium text-loss")}
          >
            {nameProblem ?? (draft.name.trim() === "" ? "Left empty, it's named after what it does." : null)}
          </p>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="shrink-0 text-[13.5px] font-medium text-g-700">Trades through</span>
          <span className="flex min-w-0 justify-end text-label text-g-600">{whoTrades}</span>
        </div>
      </div>
    </section>
  )
}
