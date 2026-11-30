import { useAtomValue } from "@effect/atom-react/Hooks"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { adminMeAtom } from "../atoms/admin.ts"
import type { AdminRole } from "../model/adminAccess.ts"

/** The signed-in admin's role; support's until it's known, so nothing offers a change it may not make. */
export const useAdminRole = (): AdminRole => {
  const me = useAtomValue(adminMeAtom)
  return AsyncResult.isSuccess(me) ? me.value.role : "support"
}
