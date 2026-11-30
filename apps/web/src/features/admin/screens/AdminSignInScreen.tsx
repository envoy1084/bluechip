import { Alert, AlertDescription } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { useAtomSet } from "@effect/atom-react/Hooks"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { adminSignInAtom } from "../atoms/admin.ts"
import { AdminAuthFrame } from "../components/AdminAuthFrame.tsx"
import { type AdminPasskeyProblem, adminPasskeyProblem } from "../model/adminSignIn.ts"

/** Admins sign in with the passkey they set up from their invite, never a user's. */
export function AdminSignInScreen() {
  const signIn = useAtomSet(adminSignInAtom, { mode: "promise" })
  const navigate = useNavigate()
  const [waiting, setWaiting] = useState(false)
  const [problem, setProblem] = useState<AdminPasskeyProblem | null>(null)

  const start = () => {
    setWaiting(true)
    setProblem(null)
    signIn().then(
      () => navigate({ to: "/admin/users" }),
      (error: unknown) => {
        setProblem(adminPasskeyProblem(error, "signIn"))
        setWaiting(false)
      }
    )
  }

  return (
    <AdminAuthFrame
      title="Sign in to the admin console"
      description="Use the passkey you set up from your invite. Sessions last 30 minutes."
    >
      <Button size="lg" className="w-full" loading={waiting} onClick={start}>
        <Icon name="face-id" size={18} />Sign in with passkey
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
