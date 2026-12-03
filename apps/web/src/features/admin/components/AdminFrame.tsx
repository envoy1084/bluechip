import type { Admin } from "@bluechip/domain/api/AdminAuthApi"
import { Logo } from "@bluechip/ui/bluechip/logo"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { Button } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { useAtomSet } from "@effect/atom-react/Hooks"
import { Link, useNavigate } from "@tanstack/react-router"
import type { ReactNode } from "react"
import { adminSignOutAtom } from "../atoms/admin.ts"
import { roleLabel } from "../model/adminAccess.ts"

const navClassName =
  "inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-label font-medium text-g-600 transition-colors duration-fast ease-brand hover:bg-g-100 hover:text-ink data-[status=active]:bg-white data-[status=active]:text-ink data-[status=active]:shadow-e1"

/** The console's frame: the lockup, its places, who's signed in and their role, and signing out. */
export function AdminFrame({ admin, children }: Readonly<{ admin: Admin | undefined; children: ReactNode }>) {
  const signOut = useAtomSet(adminSignOutAtom, { mode: "promise" })
  const navigate = useNavigate()

  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <header className="sticky top-0 z-10 border-b border-ink/6 bg-canvas/90 backdrop-blur">
        <div className="mx-auto flex min-h-[60px] w-full max-w-[1104px] flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2.5 md:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Logo />
            <span className="text-label font-semibold text-g-500">Admin</span>
          </div>
          <nav aria-label="Admin console" className="flex items-center gap-1 max-sm:order-last max-sm:w-full">
            <Link to="/admin/users" activeOptions={{ includeSearch: false }} className={navClassName}>
              <Icon name="user" size={15} />Users
            </Link>
            <Link to="/admin/switches" className={navClassName}>
              <Icon name="bolt-off" size={15} />Switches
            </Link>
            <Link to="/admin/feedback" className={navClassName}>
              <Icon name="flag" size={15} />Feedback
            </Link>
          </nav>
          <div className="flex min-w-0 items-center gap-2">
            {admin === undefined ? null : (
              <>
                <span className="truncate text-label-sm text-g-600 max-sm:hidden">{admin.name}</span>
                <StatusPill tone={admin.role === "admin" ? "pending" : "neutral"}>{roleLabel(admin.role)}</StatusPill>
              </>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void signOut().then(() => navigate({ to: "/admin/signin" }))}
            >
              <Icon name="logout" size={14} />Sign out
            </Button>
          </div>
        </div>
      </header>
      <main className="grid flex-1 content-start px-4 pt-[18px] pb-7 md:px-8 md:pt-7 md:pb-14">
        <div className="mx-auto grid w-full max-w-[1040px] min-w-0 gap-[18px]">{children}</div>
      </main>
    </div>
  )
}

/** A console page's title, a line under it, and its actions. */
export function AdminPageTitle(
  { title, sub, actions }: Readonly<{ title: string; sub?: ReactNode; actions?: ReactNode }>
) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="grid min-w-0 gap-0.5">
        <h1 className="truncate text-[22px] leading-tight font-semibold tracking-[-0.02em]">{title}</h1>
        {sub === undefined ? null : <div className="min-w-0 text-label-sm text-g-500">{sub}</div>}
      </div>
      {actions}
    </div>
  )
}
