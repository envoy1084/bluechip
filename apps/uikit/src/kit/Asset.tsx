// A drawn asset (the logo, app icons, icons, partner logos) on its ground, with its export buttons under it.
import { cn } from "@bluechip/ui/lib/cn"
import { type ReactNode, useRef } from "react"
import { ExportActions, type ExportSource } from "./export/ExportActions.tsx"

/** A drawn asset with its copy and download buttons; `name` names the files. */
export function Asset({ name, label, source = "svg", className, children }: {
  readonly name: string
  readonly label?: string | undefined
  readonly source?: ExportSource
  readonly className?: string | undefined
  readonly children: ReactNode
}) {
  const holder = useRef<HTMLDivElement>(null)

  return (
    <figure className={cn("group grid min-w-0 gap-2", className)}>
      <div ref={holder} className="grid min-h-24 place-items-center rounded-lg bg-g-50 p-4">{children}</div>
      <figcaption className="flex flex-wrap items-center justify-between gap-1">
        <span className="min-w-0 truncate text-caption text-g-600">{label ?? name}</span>
        <ExportActions name={name} source={source} target={holder} />
      </figcaption>
    </figure>
  )
}
