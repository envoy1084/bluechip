import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { useAtomRefresh, useAtomValue } from "@effect/atom-react/Hooks"
import { Navigate } from "@tanstack/react-router"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import type { ReactNode } from "react"
import { adminMeAtom } from "../atoms/admin.ts"
import { AdminFrame, AdminPage } from "../components/AdminFrame.tsx"

/**
 * The console behind its sign-in: signed-out admins go to sign in; the rest see the console in its frame, once it's
 * known who they are.
 */
export function AdminConsoleLayout({ children }: Readonly<{ children: ReactNode }>) {
  const me = useAtomValue(adminMeAtom)
  const refresh = useAtomRefresh(adminMeAtom)

  if (AsyncResult.isFailure(me)) {
    const error = AsyncResult.error(me)
    if (error._tag === "Some" && error.value._tag === "Unauthenticated") return <Navigate to="/admin/signin" replace />
    return (
      <AdminFrame admin={undefined}>
        <AdminPage title="Admin console">
          <LoadProblem what="the admin console" onRetry={refresh} />
        </AdminPage>
      </AdminFrame>
    )
  }

  // Until it's known who is signed in, the frame holds a skeleton: a signed-out admin never sees pages start to load.
  if (!AsyncResult.isSuccess(me)) {
    return (
      <AdminFrame admin={undefined}>
        <AdminPage title={<SkeletonBlock className="h-5 w-32 rounded-sm" />}>
          <div aria-busy className="grid gap-4">
            <SkeletonBlock className="h-40 w-full rounded-xl" />
            <SkeletonBlock className="h-40 w-full rounded-xl" />
          </div>
        </AdminPage>
      </AdminFrame>
    )
  }

  return <AdminFrame admin={me.value}>{children}</AdminFrame>
}
