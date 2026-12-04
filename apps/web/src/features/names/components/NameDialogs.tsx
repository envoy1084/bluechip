import { useAtom, useAtomValue } from "@effect/atom-react/Hooks"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { meAtom } from "../../../atoms/account.ts"
import { nameDialogAtom } from "../../../atoms/nameDialog.ts"
import { NameDialog } from "./NameDialog.tsx"

/** Your name, mounted once for every signed-in page; `nameDialogAtom` opens it over whatever page you're on. */
export function NameDialogs() {
  const [open, setOpen] = useAtom(nameDialogAtom)
  const me = useAtomValue(meAtom)
  if (!AsyncResult.isSuccess(me)) return null
  return <NameDialog address={me.value.account.address} open={open} onOpenChange={setOpen} />
}
