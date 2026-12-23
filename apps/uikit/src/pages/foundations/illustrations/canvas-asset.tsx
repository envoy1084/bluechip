import { type ReactNode, useRef } from "react"
import { ExportActions } from "../../../kit/export/ExportActions.tsx"

/**
 * Illustrations draw on a canvas, not in SVG, so they export as the PNG the canvas holds (at the screen's pixel
 * ratio, up to 2x). `name` names the file.
 */
export function CanvasAsset({ name, children }: { readonly name: string; readonly children: ReactNode }) {
  const holder = useRef<HTMLSpanElement>(null)
  return (
    <span className="grid justify-items-center gap-1">
      <span ref={holder} className="grid place-items-center">{children}</span>
      <ExportActions compact name={name} source="canvas" target={holder} />
    </span>
  )
}
