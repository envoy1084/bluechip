import { type ReactNode, useId, useState } from "react"
import { InputGroup, InputGroupInput, InputGroupText } from "../components/input-group.tsx"
import { SkeletonBlock } from "../components/skeleton.tsx"
import { Spinner } from "../components/spinner.tsx"
import { Icon } from "../icons/icon.tsx"
import { cn } from "../lib/cn.ts"

/** Where the handle typed stands: nothing to say yet, being checked, available, taken, or refused for a reason. */
export type NameFieldStatus = "idle" | "checking" | "available" | "taken" | "refused"

export interface NameFieldProps {
  readonly value: string
  readonly onValueChange: (value: string) => void
  readonly status: NameFieldStatus
  /** What the status means, in words: "alice.bchip.eth is free.", why it can't be had. */
  readonly message?: ReactNode
  /** Free handles to pick with one tap, shown as chips under the field. */
  readonly suggestions?: ReadonlyArray<string>
  /** The parent shown after the field. Defaults to `.bchip.eth`. */
  readonly suffix?: string
  /** Defaults to "Your name". */
  readonly label?: string
  readonly labelHidden?: boolean
  readonly placeholder?: string
  readonly disabled?: boolean
  /** `loading` while the name or its suggestions are read. */
  readonly state?: "ready" | "loading"
  readonly className?: string
}

const NO_SUGGESTIONS: ReadonlyArray<string> = []

const TONE: Readonly<Record<NameFieldStatus, string>> = {
  idle: "text-g-500",
  checking: "text-g-500",
  available: "text-gain",
  taken: "text-loss",
  refused: "text-loss"
}

function StatusIcon({ status }: Readonly<{ status: NameFieldStatus }>) {
  switch (status) {
    case "checking":
      return <Spinner size={14} />
    case "available":
      return <Icon name="check-circle" size={14} />
    case "taken":
    case "refused":
      return <Icon name="warning" size={14} />
    case "idle":
      return null
  }
}

/**
 * A name under `bchip.eth`: the handle typed before its parent, whether it can be had (checked as you type, so the
 * line under it is announced politely), and suggestions to pick with one tap. Presentational: the screen checks the
 * handle and passes the status and its words in.
 */
export function NameField(
  {
    value,
    onValueChange,
    status,
    message,
    suggestions = NO_SUGGESTIONS,
    suffix = ".bchip.eth",
    label = "Your name",
    labelHidden = false,
    placeholder = "alice",
    disabled = false,
    state = "ready",
    className
  }: NameFieldProps
) {
  const id = useId()
  const messageId = `${id}-status`
  const refused = status === "taken" || status === "refused"
  const open = suggestions.length > 0
  const [shownSuggestions, setShownSuggestions] = useState(suggestions)
  if (open && suggestions.join() !== shownSuggestions.join()) setShownSuggestions(suggestions)

  if (state === "loading") {
    return (
      <div data-slot="name-field" data-state="loading" aria-busy className={cn("grid gap-2", className)}>
        {labelHidden ? null : <SkeletonBlock className="h-4 w-20 rounded-sm" />}
        <SkeletonBlock className="h-[52px] w-full rounded-[12px]" />
        <SkeletonBlock className="h-4 w-40 rounded-sm" />
      </div>
    )
  }

  return (
    <div data-slot="name-field" data-status={status} className={cn("grid gap-2 text-left", className)}>
      <label htmlFor={id} className={cn("text-label font-semibold text-ink", labelHidden && "sr-only")}>
        {label}
      </label>
      <InputGroup size="lg">
        <InputGroupInput
          id={id}
          value={value}
          onChange={(event) => onValueChange(event.target.value)}
          placeholder={placeholder}
          disabled={disabled}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={refused || undefined}
          aria-describedby={messageId}
        />
        {/* A long parent (an agent's, under a long name) is cut short so the handle keeps room to be typed. */}
        <InputGroupText title={suffix} className="max-w-1/2 min-w-0 truncate text-[15px] font-medium text-g-500">
          {suffix}
        </InputGroupText>
      </InputGroup>
      {/* Suggestions open and close in place (the last ones stay while they close), so nothing below jumps. */}
      <div
        inert={!open}
        className={cn(
          "grid transition-[grid-template-rows,opacity] duration-base ease-brand",
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        )}
      >
        <div className="-m-1 min-h-0 overflow-hidden p-1">
          <fieldset className="m-0 flex flex-wrap items-center gap-1.5 border-0 p-0">
            <legend className="sr-only">Suggestions</legend>
            {shownSuggestions.map((handle) => (
              <button
                key={handle}
                type="button"
                disabled={disabled}
                aria-pressed={handle === value.trim()}
                onClick={() => onValueChange(handle)}
                className={cn(
                  "inline-flex h-7 cursor-pointer items-center rounded-full bg-white px-3 text-label-sm font-medium text-g-600 shadow-[inset_0_0_0_1px_var(--color-g-200)]",
                  "transition-colors duration-fast ease-brand hover:bg-g-50 hover:text-ink",
                  "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue",
                  "aria-pressed:bg-blue-50 aria-pressed:text-blue aria-pressed:shadow-[inset_0_0_0_1px_var(--color-blue-100)]",
                  "disabled:cursor-not-allowed disabled:opacity-60"
                )}
              >
                {handle}
                {suffix}
              </button>
            ))}
          </fieldset>
        </div>
      </div>
      <p
        id={messageId}
        aria-live="polite"
        className={cn("flex min-h-5 items-center gap-1.5 text-label-sm font-medium", TONE[status])}
      >
        <StatusIcon status={status} />
        {message}
      </p>
    </div>
  )
}
