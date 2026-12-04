import type { Me } from "@bluechip/domain/Account"
import { IllustratedEmpty } from "@bluechip/ui/bluechip/illustrated-empty"
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { Logo } from "@bluechip/ui/bluechip/logo"
import { Button, ButtonLink } from "@bluechip/ui/components/button"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Icon } from "@bluechip/ui/icons/icon"
import { useAtomRefresh, useAtomValue } from "@effect/atom-react/Hooks"
import { Navigate } from "@tanstack/react-router"
import { type ReactNode, useEffect, useState } from "react"
import { meAtom } from "../atoms/account.ts"
import { accountView } from "../lib/accountView.ts"
import { rememberReturnPath } from "../lib/returnPath.ts"

/** A page of its own for when the account itself can't be shown: the logo, then what happened. */
function Standalone({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <main className="grid min-h-dvh content-start justify-items-center gap-10 bg-canvas px-4 pt-6 pb-10">
      <Logo />
      <div className="w-full max-w-md">{children}</div>
    </main>
  )
}

/** Sends a signed-out visitor to the welcome page, keeping where they were to come back to once signed in. */
function SignInFirst() {
  // Read as it renders: `Navigate` (a child, whose effect runs first) moves the location before this one's effect.
  const [from] = useState(() => `${window.location.pathname}${window.location.search}`)
  useEffect(() => rememberReturnPath(from), [from])
  return <Navigate to="/welcome" />
}

/**
 * Renders its children for the signed-in user. Without a session it sends the visitor to the landing page to sign
 * in; if the session ends while they are here (expired or signed out elsewhere), it says they were signed out and
 * offers to sign in again. An app older than the server asks for a reload; any other failure keeps the account
 * already shown.
 */
export function SignedIn({ children }: Readonly<{ children: (me: Me) => ReactNode }>) {
  const view = accountView(useAtomValue(meAtom))
  const refresh = useAtomRefresh(meAtom)

  if (view._tag === "signedIn") return children(view.me)
  if (view._tag === "loading") {
    return (
      <div className="mx-auto grid max-w-md gap-3 px-4 py-24" aria-busy>
        <SkeletonBlock className="h-8 w-40" />
        <SkeletonBlock className="h-24 w-full" />
      </div>
    )
  }

  if (view._tag === "outdated") {
    return (
      <Standalone>
        <IllustratedEmpty
          illustration="paper-plane"
          size={120}
          title="A new version of bluechip is ready"
          action={
            <Button onClick={() => window.location.reload()}>
              <Icon name="refresh" size={14} />Reload
            </Button>
          }
        >
          Reload to keep using the app. Your agents keep trading inside their limits meanwhile.
        </IllustratedEmpty>
      </Standalone>
    )
  }

  if (view._tag === "signIn") return <SignInFirst />
  // The whole page goes, so nothing behind it reads as a connection problem; signing in loads the app afresh, with
  // nothing of this session's left in memory.
  if (view._tag === "signInAgain") {
    return (
      <Standalone>
        <IllustratedEmpty
          illustration="passkey"
          size={120}
          title="You were signed out"
          action={<ButtonLink href="/welcome">Sign in again</ButtonLink>}
        >
          Your session ended on another device or tab, or after 30 days. Your agents keep trading inside their limits.
        </IllustratedEmpty>
      </Standalone>
    )
  }
  return (
    <Standalone>
      <LoadProblem what="your account" onRetry={refresh} variant="card" safe />
    </Standalone>
  )
}
