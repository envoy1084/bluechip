import { SwitchBanner } from "@bluechip/ui/bluechip/switch-banner"
import { cn } from "@bluechip/ui/lib/cn"
import { useAtomRefresh, useAtomValue } from "@effect/atom-react/Hooks"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { useInterval } from "usehooks-ts"
import { systemStatusAtom } from "../../atoms/system.ts"
import { useStockLookup } from "../../hooks/useStockLookup.ts"
import { switchNotices } from "../../lib/switchWords.ts"

// A switch is flipped by an admin, not by anything in your event stream: read it again this often.
const REFRESH_MS = 60_000

/**
 * At the top of every signed-in page, what bluechip has switched off and why, most important first; nothing while
 * everything is on, or while the status can't be read (the page itself says when the server is down). Shown, it
 * pushes the page down once.
 */
export function SwitchBanners({ className }: Readonly<{ className?: string }>) {
  const status = useAtomValue(systemStatusAtom)
  const refresh = useAtomRefresh(systemStatusAtom)
  const { nameOf } = useStockLookup()
  useInterval(refresh, REFRESH_MS)

  const notices = AsyncResult.isSuccess(status) ? switchNotices(status.value, nameOf) : []
  if (notices.length === 0) return null

  return (
    <div className={cn("grid gap-2 px-4 pt-3 md:px-7", className)}>
      {notices.map((notice) => (
        <SwitchBanner
          key={notice.part}
          part={notice.part}
          stocks={notice.stocks}
          reason={notice.reason}
        />
      ))}
    </div>
  )
}
