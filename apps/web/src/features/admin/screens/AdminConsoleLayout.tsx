import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { useAtomRefresh, useAtomValue } from "@effect/atom-react/Hooks"
import { Navigate } from "@tanstack/react-router"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import type { ReactNode } from "react"
import { adminMeAtom } from "../atoms/admin.ts"
import { AdminFrame } from "../components/AdminFrame.tsx"

/** The console behind its sign-in: signed-out admins go to sign in; the rest see the console in its frame. */
export function AdminConsoleLayout({ children }: Readonly<{ children: ReactNode }>) {
  const me = useAtomValue(adminMeAtom)
  const refresh = useAtomRefresh(adminMeAtom)

  if (AsyncResult.isFailure(me)) {
    const error = AsyncResult.error(me)
    if (error._tag === "Some" && error.value._tag === "Unauthenticated") return <Navigate to="/admin/signin" replace />
    return (
      <AdminFrame admin={undefined}>
        <LoadProblem what="the admin console" onRetry={refresh} />
      </AdminFrame>
    )
  }

  return <AdminFrame admin={AsyncResult.isSuccess(me) ? me.value : undefined}>{children}</AdminFrame>
}
