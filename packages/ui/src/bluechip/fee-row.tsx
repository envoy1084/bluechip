import { SkeletonBlock } from "../components/skeleton.tsx"
import { OrderPreviewRow } from "./order-preview.tsx"

/**
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export interface FeeRowProps {
  /**
   * `ready` with the fee's amount, `loading` while the trade is routed, `rate` when only the plan's rate is known (the
   * route couldn't be read).
   */
  readonly state?: "ready" | "loading" | "rate"
  /** The plan's rate: "0.30%". */
  readonly rate: string
  /** What the fee takes from this trade: "$0.15". Needed when `ready`. */
  readonly amount?: string
  readonly className?: string
}

/**
 * bluechip's fee on a trade, a line of its order preview before Face ID: its rate and what it takes ("0.30%, $0.15"),
 * a shimmer while the trade is routed, or the rate alone when the amount can't be known yet.
 *
 * **Example** (A $50 buy on Free)
 *
 * ```tsx
 * import { FeeRow } from "@bluechip/ui/bluechip/fee-row"
 * import { OrderPreview } from "@bluechip/ui/bluechip/order-preview"
 *
 * <OrderPreview>
 *   <FeeRow rate="0.30%" amount="$0.15" />
 * </OrderPreview>
 * ```
 *
 * @since 0.0.0
 * @category components
 * @stability unstable
 */
export function FeeRow({ state = "ready", rate, amount, className }: FeeRowProps) {
  return (
    <OrderPreviewRow
      data-slot="fee-row"
      data-state={state}
      label="bluechip fee"
      {...(className === undefined ? {} : { className })}
    >
      {state === "loading" ?
        (
          <SkeletonBlock
            aria-label="Working out the fee"
            className="my-[3px] h-3.5 w-24 bg-[linear-gradient(90deg,var(--color-g-200)_0%,var(--color-g-100)_40%,var(--color-g-200)_80%)]"
          />
        ) :
        state === "rate" || amount === undefined ?
        `${rate} of the trade` :
        `${rate}, ${amount}`}
    </OrderPreviewRow>
  )
}
