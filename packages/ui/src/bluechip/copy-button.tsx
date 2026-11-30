import { useDebouncedCallback } from "@tanstack/react-pacer/debouncer"
import { useState } from "react"
import { toast } from "../components/toast.tsx"
import { CopyIcon } from "../icons/copy-icon.tsx"
import { cn } from "../lib/cn.ts"

const COPIED_FOR = 1600

/**
 * A quiet button that copies `text` (a code, an id) beside where it's shown; a check shows for a moment once it's
 * copied, and a toast says so when it couldn't be. `what` names it: "Copy the code", "The code copied".
 */
export function CopyButton(
  { text, what, size = "sm", className }: Readonly<{
    text: string
    what: string
    size?: "sm" | "md"
    className?: string
  }>
) {
  const [copied, setCopied] = useState(false)
  const settle = useDebouncedCallback(() => setCopied(false), { wait: COPIED_FOR })

  return (
    <button
      type="button"
      aria-label={copied ? `${what} copied` : `Copy ${what}`}
      onClick={() =>
        navigator.clipboard.writeText(text).then(
          () => {
            setCopied(true)
            settle()
          },
          () => toast.error(`Couldn't copy ${what}`, { description: "Select it and copy it by hand." })
        )}
      className={cn(
        "grid shrink-0 cursor-pointer place-items-center rounded-full text-g-500 transition-colors duration-fast ease-brand",
        "hover:bg-g-100 hover:text-ink focus-visible:outline-2 focus-visible:outline-blue",
        size === "md" ? "size-9 bg-white shadow-[0_0_0_1px_rgba(10,11,13,.08)]" : "size-6",
        className
      )}
    >
      <CopyIcon copied={copied} size={size === "md" ? 16 : 12} />
    </button>
  )
}
