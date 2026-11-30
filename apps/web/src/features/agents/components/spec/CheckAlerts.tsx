import { policyOf } from "@bluechip/domain/policies/Catalog"
import { Alert, AlertDescription, AlertTitle } from "@bluechip/ui/components/alert"
import type { SpecChecking } from "../../hooks/useAgentForm.ts"

/** What the spec check said against locking them: that it couldn't check, with try again, or each problem. */
export function CheckAlerts(
  { checking, onRetry, what = "these rules" }: Readonly<{
    checking: SpecChecking
    onRetry: () => void
    /** What was checked, in "We couldn't check … just now". */
    what?: string
  }>
) {
  if (checking.status === "failed") {
    return (
      <Alert variant="destructive">
        <AlertDescription>
          We couldn't check {what} just now.{" "}
          <button type="button" className="font-semibold underline" onClick={onRetry}>Try again</button>
        </AlertDescription>
      </Alert>
    )
  }
  if (checking.status !== "checked" || checking.check.problems.length === 0) return null

  return (
    <Alert variant="destructive">
      <AlertTitle>These rules can't be locked yet</AlertTitle>
      <AlertDescription>
        <ul className="grid gap-1">
          {checking.check.problems.map((found) => (
            <li key={`${found.policy}-${found.field}-${found.message}`}>
              {policyOf(found.policy).title}: {found.message}
            </li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  )
}
