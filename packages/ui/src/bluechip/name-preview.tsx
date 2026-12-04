import { avatarSvg, headerSvg } from "@bluechip/domain/art/Art"
import { useMemo } from "react"
import { cn } from "../lib/cn.ts"
import { shortAddress } from "./address-chip.tsx"

const svgUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`

/**
 * The props of {@link NamePreview}.
 *
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export interface NamePreviewProps {
  /** The account's art seed (its address): the header and butterfly its name carries. */
  readonly seed: string
  /** The handle as typed; empty shows a placeholder. */
  readonly handle: string
  /** The parent every name is under: `bchip.eth`. */
  readonly parent: string
  /** The account the name points to. */
  readonly address: string
  /** Shown greyed while nothing is typed. Defaults to "yourname". */
  readonly placeholder?: string
  readonly className?: string
}

/**
 * What a name will look like before it's claimed: the account's header and butterfly, the name as it's typed and the
 * address it points to, as wallets and its profile will show it.
 *
 * **Example** (While typing)
 *
 * ```tsx
 * import { NamePreview } from "@bluechip/ui/bluechip/name-preview"
 *
 * <NamePreview seed={address} handle="jordan" parent="bchip.eth" address={address} />
 * ```
 *
 * @since 0.0.0
 * @category components
 * @stability unstable
 */
export function NamePreview(
  { seed, handle, parent, address, placeholder = "yourname", className }: NamePreviewProps
) {
  const art = useMemo(() => ({ header: svgUrl(headerSvg(seed)), avatar: svgUrl(avatarSvg(seed)) }), [seed])
  const empty = handle === ""

  return (
    <div
      data-slot="name-preview"
      aria-hidden
      className={cn("overflow-hidden rounded-xl bg-white shadow-[inset_0_0_0_1px_var(--color-g-100)]", className)}
    >
      <img src={art.header} alt="" className="aspect-[4/1] w-full object-cover" />
      <div className="flex items-end gap-3 px-4 pb-4">
        <img
          src={art.avatar}
          alt=""
          className="-mt-7 size-16 shrink-0 rounded-[14px] bg-white p-1 shadow-e3 [image-rendering:pixelated]"
        />
        <span className="grid min-w-0 gap-0.5 pb-0.5 text-left">
          <span className="truncate text-[17px] font-semibold tracking-[-0.02em]">
            <span className={empty ? "text-g-300" : "text-ink"}>{empty ? placeholder : handle}</span>
            <span className="text-g-400">.{parent}</span>
          </span>
          <span className="truncate font-mono text-[12px] text-g-500">{shortAddress(address)}</span>
        </span>
      </div>
    </div>
  )
}
