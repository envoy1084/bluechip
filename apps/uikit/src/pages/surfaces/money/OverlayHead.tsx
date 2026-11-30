// A dialog's or sheet's head drawn in place, so its body can be read without opening it. Kit-only.
import type { ReactNode } from "react"

export function OverlayHead({ title, description }: { readonly title: string; readonly description: ReactNode }) {
  return (
    <div className="grid gap-1.5 pb-4">
      <h2 className="text-title-3 font-semibold">{title}</h2>
      <p className="text-body-sm text-g-600">{description}</p>
    </div>
  )
}
