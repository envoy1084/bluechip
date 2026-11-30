import type { ReactNode } from "react"
import { Alert, AlertDescription, AlertTitle } from "../components/alert.tsx"
import type { IconName } from "../icons/icon.tsx"

/**
 * What bluechip switched off: every trade, trading in some stocks, sponsored gas, automations, the assistant or the
 * Telegram bot; or `bundler`, when the network that sends trades isn't answering.
 *
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export type SwitchedPart = "trading" | "stocks" | "sponsorship" | "automations" | "assistant" | "telegram" | "bundler"

/**
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export interface SwitchBannerProps {
  readonly part: SwitchedPart
  /** For `stocks`: the stocks' names, "Nvidia", "Tesla". */
  readonly stocks?: ReadonlyArray<string>
  /** Why, in bluechip's own words: "Nvidia's price feed is late." */
  readonly reason?: string | null
  /** What you can still do: a link to your money, to Telegram. */
  readonly action?: ReactNode
  readonly className?: string
}

const NO_STOCKS: ReadonlyArray<string> = []

const and = (names: ReadonlyArray<string>): string =>
  names.length <= 1 ? (names[0] ?? "some stocks") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`

const copyOf = (
  part: SwitchedPart,
  stocks: ReadonlyArray<string>
): { readonly title: string; readonly line: string; readonly icon: IconName } => {
  switch (part) {
    case "trading":
      return {
        title: "Trading is paused",
        line: "bluechip has paused every trade for now. Your money stays where it is, and you can still pause agents.",
        icon: "pause"
      }
    case "stocks":
      return {
        title: `Trading in ${and(stocks)} is paused`,
        line: "Those trades wait until it's back. Everything else trades as usual.",
        icon: "pause"
      }
    case "sponsorship":
      return {
        title: "Sponsored gas is paused",
        line: "Trades pay their gas from your cash if your gas setting allows it, and wait if it doesn't.",
        icon: "zap"
      }
    case "automations":
      return {
        title: "Automations are paused",
        line: "None of them run until bluechip turns them back on. Your agents keep their limits.",
        icon: "pause"
      }
    case "assistant":
      return {
        title: "The assistant is off for now",
        line: "Everything else works as usual.",
        icon: "chat"
      }
    case "telegram":
      return {
        title: "Telegram is off for now",
        line: "The bot won't answer or send messages until it's back. The app works as usual.",
        icon: "send"
      }
    case "bundler":
      return {
        title: "Trades are slow to go out",
        line:
          "The network that sends trades to Base isn't answering. Only safety actions go out; trades wait and go once it's back.",
        icon: "globe"
      }
  }
}

/**
 * A page banner for a part of bluechip that's switched off, and why: it says what still works, so nobody wonders
 * whether their money is stuck. It waits for the reader (`role="status"`), never interrupts.
 *
 * **Example** (Trading off for one stock)
 *
 * ```tsx
 * import { SwitchBanner } from "@bluechip/ui/bluechip/switch-banner"
 *
 * <SwitchBanner part="stocks" stocks={["Nvidia"]} reason="Nvidia's price feed is late." />
 * ```
 *
 * @since 0.0.0
 * @category components
 * @stability unstable
 */
export function SwitchBanner({ part, stocks = NO_STOCKS, reason, action, className }: SwitchBannerProps) {
  const { title, line, icon } = copyOf(part, stocks)

  return (
    <Alert
      data-slot="switch-banner"
      data-part={part}
      variant="warning"
      icon={icon}
      {...(className === undefined ? {} : { className })}
    >
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>
        {reason === undefined || reason === null ? line : `${reason} ${line}`}
      </AlertDescription>
      {action === undefined
        ? null
        : (
          <div className="col-start-2 mt-2 sm:col-start-3 sm:row-span-2 sm:row-start-1 sm:mt-0 sm:self-center">
            {action}
          </div>
        )}
    </Alert>
  )
}
