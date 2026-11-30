import { Button } from "@bluechip/ui/components/button"
import { useRef } from "react"
import type { ReactNode } from "react"

/**
 * Illustrations draw on a canvas, not in SVG, so they download as the PNG the canvas holds (at the screen's pixel
 * ratio). `name` names the file.
 */
export function CanvasPng({ name, children }: { readonly name: string; readonly children: ReactNode }) {
  const holder = useRef<HTMLSpanElement>(null)
  return (
    <span className="grid justify-items-center gap-1.5">
      <span ref={holder} className="grid place-items-center">{children}</span>
      <Button
        size="xs"
        variant="ghost"
        onClick={() => {
          const canvas = holder.current?.querySelector("canvas")
          if (canvas === null || canvas === undefined) return
          const link = document.createElement("a")
          link.href = canvas.toDataURL("image/png")
          link.download = `${name}.png`
          link.click()
        }}
      >
        PNG
      </Button>
    </span>
  )
}
