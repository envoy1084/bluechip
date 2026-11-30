// A screen in one of its states, at a desktop's width and then a phone's: how every surface page's Screen section
// shows the feature's screens.
import type { ReactNode } from "react"
import { InContext } from "../../../kit/Page.tsx"

/** `render(false)` in a page frame, then `render(true)` in a phone frame. */
export function PageAndPhone({ render }: { readonly render: (phone: boolean) => ReactNode }) {
  return (
    <div className="grid gap-4">
      <InContext frame="page">{render(false)}</InContext>
      <InContext frame="phone" className="p-0">
        <div className="overflow-hidden rounded-[28px]">{render(true)}</div>
      </InContext>
    </div>
  )
}
