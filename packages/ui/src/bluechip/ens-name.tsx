import { useEffect, useState } from "react"
import { Popover, PopoverContent, PopoverTrigger } from "../components/popover.tsx"
import { cn } from "../lib/cn.ts"
import { splitEnsName } from "../lib/ensName.ts"

export interface EnsNameProps {
  /** The whole name: `alice.bchip.eth`. */
  readonly name: string
  /** The address it points to, shown with the whole name when it's opened. */
  readonly address?: string
  /**
   * `false` inside something you press already (a list row that opens its details): no popover of its own, the whole
   * name in the row's tooltip instead. Defaults to true.
   */
  readonly interactive?: boolean
  /** The parent's look, when it's set apart from the handle (quieter in a badge). */
  readonly parentClassName?: string
  readonly className?: string
}

/** Whether `element`'s text is cut off, measured again whenever its size changes. */
function useCutOff(element: HTMLElement | null): boolean {
  const [cutOff, setCutOff] = useState(false)

  useEffect(() => {
    if (element === null) return
    const measure = () => setCutOff(element.scrollWidth > element.clientWidth)
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [element])

  return cutOff
}

/**
 * An ENS name on one line, filling the space it's given: a long name shortens the start of its handle with an
 * ellipsis and always keeps its parent (`averyvery….bchip.eth`). When it's cut off, or there's an address to show,
 * hovering, focusing or tapping it opens the whole name and the address.
 */
export function EnsName({ name, address, interactive = true, parentClassName, className }: EnsNameProps) {
  const { head, tail } = splitEnsName(name)
  const [headElement, setHeadElement] = useState<HTMLSpanElement | null>(null)
  const cutOff = useCutOff(headElement)
  const [open, setOpen] = useState(false)

  const text = (
    <>
      <span ref={setHeadElement} className="min-w-0 truncate">{head}</span>
      <span className={cn("shrink-0", parentClassName)}>{tail}</span>
    </>
  )

  if (!interactive || (!cutOff && address === undefined)) {
    return (
      <span
        data-slot="ens-name"
        title={cutOff ? name : undefined}
        className={cn("inline-flex max-w-full min-w-0", className)}
      >
        {text}
      </span>
    )
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        data-slot="ens-name"
        openOnHover
        delay={250}
        aria-label={address === undefined ? name : `${name}, ${address}`}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        className={cn(
          "inline-flex max-w-full min-w-0 cursor-default rounded-sm text-left text-inherit",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue",
          className
        )}
      >
        {text}
      </PopoverTrigger>
      <PopoverContent side="top" align="center" className="w-auto max-w-[min(400px,calc(100vw-16px))] gap-1 p-3">
        <b className="text-label font-semibold break-all text-ink">{name}</b>
        {address === undefined ?
          null :
          (
            <span className="font-mono text-caption whitespace-nowrap text-g-500 max-sm:break-all max-sm:whitespace-normal">
              {address}
            </span>
          )}
      </PopoverContent>
    </Popover>
  )
}
