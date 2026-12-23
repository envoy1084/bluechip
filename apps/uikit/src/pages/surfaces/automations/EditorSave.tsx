// The automation editor's side column (`features/automations/components/editor/EditorSummary.tsx`, `SaveBar.tsx`):
// the sentence it will do with its name and who trades, then Save with what stops it.
import { LimitNotice } from "@bluechip/ui/bluechip/limit-notice"
import { Alert, AlertDescription, AlertTitle } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import { Input } from "@bluechip/ui/components/input"
import { Kbd, KbdGroup } from "@bluechip/ui/components/kbd"
import { Spinner } from "@bluechip/ui/components/spinner"
import { Icon } from "@bluechip/ui/icons/icon"
import { Illustration } from "@bluechip/ui/illustrations/illustration"
import { cn } from "@bluechip/ui/lib/cn"
import { Fragment, type ReactNode, useState } from "react"
import { SettingsChips } from "./parts.tsx"

const PHRASES = ["When Nvidia falls 10% from its high", "only while the market is open", "buy $100 of Nvidia"]

/** What it will do as you set it, each phrase leading to its part, then its name and who trades. */
export function EditorSummary(
  { whoTrades }: { readonly whoTrades: ReactNode }
) {
  const [name, setName] = useState("")
  const [changed, setChanged] = useState(2)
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
          {PHRASES.map((phrase, index) => (
            <Fragment key={phrase}>
              <button
                type="button"
                onClick={() => setChanged(index)}
                className={cn(
                  "-mx-0.5 cursor-pointer rounded-[5px] px-0.5 text-left underline decoration-dotted underline-offset-[5px] outline-none hover:decoration-solid",
                  // Its when, its only-if and its then each in their own colour, as the web app's summary.
                  index === 0 ?
                    "text-blue decoration-blue/40" :
                    index === PHRASES.length - 1 ?
                    "text-gain decoration-gain/40" :
                    "text-warn decoration-warn/40",
                  index === changed && "bg-blue-100 decoration-solid"
                )}
              >
                {phrase}
              </button>
              {index === PHRASES.length - 1 ? "." : ", "}
            </Fragment>
          ))}
        </p>
        <div className="[&_svg]:text-g-500">
          <SettingsChips
            chips={[{ icon: "timer", text: "Waits 1 day between runs" }, {
              icon: "sun",
              text: "Only while the market is open"
            }]}
          />
        </div>
      </div>
      <div className="grid gap-3.5 border-t border-g-100 pt-4">
        <div className="grid gap-1.5">
          <label htmlFor="kit-automation-name" className="text-[13.5px] font-medium text-g-700">Name</label>
          <Input
            id="kit-automation-name"
            value={name}
            maxLength={60}
            placeholder="Buy $100 of Nvidia"
            onChange={(event) => setName(event.currentTarget.value)}
          />
          <p className="text-label-sm text-g-500">
            {name.trim() === "" ? "Left empty, it's named after what it does." : null}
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

/**
 * Whether bluechip has read the draft yet, and what it found; `limited` is a save the plan refused (one more active
 * automation than it allows).
 */
export type Reading = "checking" | "failed" | "ready" | "problems" | "limited"

const READING: Readonly<Record<Reading, ReactNode>> = {
  checking: (
    <>
      <Spinner size={14} />Checking it
    </>
  ),
  failed: (
    <>
      <Icon name="warning" size={15} className="text-loss" />Not checked
    </>
  ),
  problems: (
    <>
      <Icon name="error" size={15} className="text-loss" />1 thing to fix
    </>
  ),
  // Save being enabled says it: only what holds it back is told.
  ready: null,
  limited: null
}

/** What stops it from saving, each problem leading to its part, or that bluechip couldn't check it. */
export function SaveProblems({ reading, onRetry }: { readonly reading: Reading; readonly onRetry?: () => void }) {
  if (reading === "failed") {
    return (
      <Alert variant="destructive">
        <AlertDescription>
          We couldn't check it just now.{" "}
          <button type="button" className="cursor-pointer font-semibold underline" onClick={onRetry}>
            Try again
          </button>
        </AlertDescription>
      </Alert>
    )
  }
  if (reading === "limited") {
    return (
      <LimitNotice
        title="No more active automations on your plan"
        lift="Plus allows 25 active automations."
        action={<Button variant="secondary" size="sm">See your plan</Button>}
      >
        You have 5 active automations, the most your plan allows.
      </LimitNotice>
    )
  }
  if (reading !== "problems") return null
  return (
    <Alert variant="destructive">
      <AlertTitle>It can't run yet</AlertTitle>
      <AlertDescription>
        <ul className="grid gap-1">
          <li>
            <button type="button" className="cursor-pointer text-left underline-offset-2 hover:underline">
              Then: $300 is over Nimbus's largest trade of $100.
            </button>
          </li>
        </ul>
      </AlertDescription>
    </Alert>
  )
}

/** Save, always in reach: what holds the draft back, Cancel and Save, which ⌘ with Enter presses too. */
export function SaveBar({ reading, saveLabel, footer, onSaved }: {
  readonly reading: Reading
  readonly saveLabel: string
  readonly footer?: ReactNode
  readonly onSaved?: () => void
}) {
  const [saving, setSaving] = useState(false)

  const save = () => {
    setSaving(true)
    setTimeout(() => {
      setSaving(false)
      onSaved?.()
    }, 700)
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg bg-white/95 p-3 shadow-e3 backdrop-blur">
      <span aria-live="polite" className="mr-auto inline-flex items-center gap-1.5 text-label font-medium text-g-600">
        {READING[reading]}
      </span>
      <div className="flex items-center gap-2">
        {footer}
        <Button size="lg" disabled={reading !== "ready" && reading !== "limited"} loading={saving} onClick={save}>
          {saveLabel}
          <KbdGroup aria-hidden className="ml-1 hidden sm:inline-flex">
            <Kbd variant="inverse">⌘↵</Kbd>
          </KbdGroup>
        </Button>
      </div>
    </div>
  )
}
