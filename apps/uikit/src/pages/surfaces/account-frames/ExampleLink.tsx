// Where a link in an example goes: nowhere in the kit, the top of its page. Passed as a `ButtonLink`'s `render`, as the
// web passes its router's `Link`.
import type { ComponentProps } from "react"

export function ExampleLink({ href = "#screen", children, ...props }: ComponentProps<"a">) {
  return <a href={href} {...props}>{children}</a>
}
