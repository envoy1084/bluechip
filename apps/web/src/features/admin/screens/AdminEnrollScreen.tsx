import { Alert, AlertDescription } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { useAtomSet } from "@effect/atom-react/Hooks"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { adminEnrollAtom } from "../atoms/admin.ts"
import { AdminAuthFrame } from "../components/AdminAuthFrame.tsx"
import { type AdminPasskeyProblem, adminPasskeyProblem } from "../model/adminSignIn.ts"

/**
 * An invite's link: the admin sets up a passkey of their own with its one-time code, valid 24 hours, and is signed in
 * with it.
 */
export function AdminEnrollScreen({ code }: Readonly<{ code: string | undefined }>) {
  const enroll = useAtomSet(adminEnrollAtom, { mode: "promise" })
  const navigate = useNavigate()
  const [waiting, setWaiting] = useState(false)
  const [problem, setProblem] = useState<AdminPasskeyProblem | null>(null)

  if (code === undefined) {
    return (
      <AdminAuthFrame
        title="This link has no invite"
        description="Open the whole link you were sent, or ask for a new invite."
      >
        {null}
      </AdminAuthFrame>
    )
  }

  const start = () => {
    setWaiting(true)
    setProblem(null)
    enroll(code).then(
      () => navigate({ to: "/admin/users" }),
      (error: unknown) => {
        setProblem(adminPasskeyProblem(error, "enroll"))
        setWaiting(false)
      }
    )
  }

  return (
    <AdminAuthFrame
      title="Set up your admin passkey"
      description="This invite works once, for 24 hours. The passkey you make is the only way into the console."
    >
      <Button size="lg" className="w-full" loading={waiting} onClick={start}>
        <Icon name="face-id" size={18} />Create passkey
      </Button>
      {problem === null ? null : problem.quiet ?
        <output className="block text-label-sm text-g-600">{problem.text}</output> :
        (
          <Alert variant="warning" className="text-left">
            <AlertDescription>{problem.text}</AlertDescription>
          </Alert>
        )}
    </AdminAuthFrame>
  )
}
