import { useId } from "react"
import { Button } from "../components/button.tsx"
import { RadioCard, RadioCardContent, RadioCardIcon, RadioGroup } from "../components/radio-group.tsx"
import { SkeletonBlock } from "../components/skeleton.tsx"
import { Icon, type IconName } from "../icons/icon.tsx"
import { cn } from "../lib/cn.ts"
import { formatMoney } from "../lib/format.ts"
import { UsageMeter } from "./usage-meter.tsx"

/**
 * Who pays a trade's gas: sponsored while the month's budget lasts, then your cash (`sponsoredFirst`); always your
 * cash (`usdcOnly`); or sponsored only, trades waiting once the budget is spent (`sponsoredOnly`).
 *
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export type GasMode = "sponsoredFirst" | "usdcOnly" | "sponsoredOnly"

const TITLE = "Who pays for gas"

const MODES: ReadonlyArray<
  { readonly mode: GasMode; readonly title: string; readonly line: string; readonly icon: IconName }
> = [
  {
    mode: "sponsoredFirst",
    title: "Sponsored, then your cash",
    line: "bluechip pays your gas while this month's budget lasts. After that it comes from your cash (USDC).",
    icon: "gift"
  },
  {
    mode: "usdcOnly",
    title: "Always from your cash",
    line: "Every trade pays its own gas from your cash (USDC).",
    icon: "cash"
  },
  {
    mode: "sponsoredOnly",
    title: "Sponsored only",
    line: "bluechip pays your gas. Once this month's budget is spent, trades wait until it resets.",
    icon: "hourglass"
  }
]

/**
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export interface GasModePickerProps {
  /** `loading` while the setting is read, `error` when it couldn't be. */
  readonly state?: "ready" | "loading" | "error"
  /** The chosen mode, controlled. */
  readonly value?: GasMode
  /** The mode to start on, uncontrolled. */
  readonly defaultValue?: GasMode
  readonly onValueChange?: (mode: GasMode) => void
  /** The modes your plan allows; the others are shown, but can't be chosen. Every mode by default. */
  readonly allowed?: ReadonlyArray<GasMode>
  /** This month's sponsored gas: dollars used of the budget, and when it starts again in the reader's time ("1
   * December"). Left out where the page shows it already, as the plan's usage does. */
  readonly budget?: { readonly used: number; readonly limit: number; readonly resetsAt: string }
  /** While a change is on its way. */
  readonly disabled?: boolean
  /** The way to read it again, when it failed. */
  readonly onRetry?: () => void
  /** Its own title and line; off when the card it sits in says them already. */
  readonly heading?: boolean
  readonly className?: string
}

/**
 * Your gas setting for trades in words, with this month's sponsored budget left when `budget` is given. Safety (pausing an agent, cancelling
 * a recovery) is always sponsored, whatever you choose. Arrow keys move the choice.
 *
 * **Example** (The default, with most of the budget left)
 *
 * ```tsx
 * import { GasModePicker } from "@bluechip/ui/bluechip/gas-mode-picker"
 *
 * <GasModePicker value="sponsoredFirst" onValueChange={save} budget={{ used: 0.6, limit: 2, resetsAt: "1 December" }} />
 * ```
 *
 * @since 0.0.0
 * @category components
 * @stability unstable
 */
export function GasModePicker(
  {
    state = "ready",
    value,
    defaultValue,
    onValueChange,
    allowed,
    budget,
    disabled = false,
    onRetry,
    heading = true,
    className
  }: GasModePickerProps
) {
  const legend = useId()

  return (
    <section
      data-slot="gas-mode-picker"
      data-state={state}
      {...(heading ? { "aria-labelledby": legend } : { "aria-label": TITLE })}
      aria-busy={state === "loading" || undefined}
      className={cn("grid gap-3.5", className)}
    >
      {heading ?
        (
          <div className="grid gap-0.5">
            <h3 id={legend} className="text-body-sm font-semibold">{TITLE}</h3>
            <p className="text-label-sm text-g-500">Safety actions, like pausing an agent, are always sponsored.</p>
          </div>
        ) :
        null}

      {state === "loading" ?
        (
          <div className="grid gap-3">
            {MODES.map(({ mode }) => <SkeletonBlock key={mode} className="h-[74px] w-full rounded-lg" />)}
          </div>
        ) :
        state === "error" ?
        (
          <div className="grid justify-items-start gap-2">
            <p className="flex items-center gap-1.5 text-label text-g-700">
              <Icon name="error" size={14} className="text-loss" />
              We couldn't load your gas setting. Nothing about it changed.
            </p>
            {onRetry === undefined ? null : <Button variant="secondary" size="sm" onClick={onRetry}>Try again</Button>}
          </div>
        ) :
        (
          <>
            <RadioGroup
              {...(heading ? { "aria-labelledby": legend } : { "aria-label": TITLE })}
              disabled={disabled}
              {...(value === undefined ? {} : { value })}
              {...(defaultValue === undefined ? {} : { defaultValue })}
              {...(onValueChange === undefined ? {} : {
                // The group only holds the modes listed below.
                onValueChange: (mode: unknown) => onValueChange(mode as GasMode)
              })}
            >
              {MODES.map(({ mode, title, line, icon }) => {
                const locked = allowed !== undefined && !allowed.includes(mode)
                return (
                  <RadioCard key={mode} value={mode} disabled={locked} aria-label={title}>
                    <RadioCardIcon>
                      <Icon name={icon} size={16} />
                    </RadioCardIcon>
                    <RadioCardContent>
                      <strong>{title}</strong>
                      {locked ? `${line} Your plan doesn't include it.` : line}
                    </RadioCardContent>
                  </RadioCard>
                )
              })}
            </RadioGroup>
            {budget === undefined ? null : (
              <UsageMeter
                label="Sponsored gas this month"
                used={budget.used}
                limit={budget.limit}
                format={formatMoney}
                period="this month"
                resetsAt={budget.resetsAt}
                className="rounded-md px-3 py-2.5 surface-well"
              />
            )}
          </>
        )}
    </section>
  )
}
