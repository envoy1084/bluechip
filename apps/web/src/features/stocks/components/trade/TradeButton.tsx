import { Button } from "@bluechip/ui/components/button"
import { Spinner } from "@bluechip/ui/components/spinner"
import { TextMorph } from "@bluechip/ui/components/text-morph"
import { Icon } from "@bluechip/ui/icons/icon"
import { cn } from "@bluechip/ui/lib/cn"
import { ButtonCheck } from "@bluechip/ui/motion/button-check"
import type { TradeSide } from "../../../../lib/tradeAmount.ts"

/** Where signing stands: nothing yet, the price checked, Face ID asked, or signed. */
export type SigningStep = "idle" | "preparing" | "signing" | "signed"

const LABELS: Readonly<Record<Exclude<SigningStep, "idle">, string>> = {
  preparing: "Checking the price…",
  signing: "Waiting for Face ID…",
  signed: "Signed with Face ID"
}

/** The trade's Face ID button: its label and icon morph through the steps of signing. */
export function TradeButton(
  { side, step, disabled }: Readonly<{ side: TradeSide; step: SigningStep; disabled: boolean }>
) {
  const busy = step !== "idle"

  return (
    <Button
      type="submit"
      size="lg"
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={cn(
        "gap-2.5 transition-[background,box-shadow,filter] duration-slow disabled:opacity-100 aria-busy:grayscale-0",
        busy && "disabled:grayscale-0"
      )}
    >
      {step === "preparing" ?
        <Spinner size={16} /> :
        step === "signing" ?
        (
          <span className="relative grid place-items-center">
            <i
              aria-hidden
              className="absolute size-5 animate-ping rounded-full bg-white/15 [animation-duration:1.8s] motion-reduce:hidden"
            />
            <Icon name="face-id" size={18} />
          </span>
        ) :
        step === "signed" ?
        <ButtonCheck /> :
        <Icon name="face-id" size={18} />}
      <TextMorph>{step === "idle" ? `${side === "buy" ? "Buy" : "Sell"} with Face ID` : LABELS[step]}</TextMorph>
    </Button>
  )
}
