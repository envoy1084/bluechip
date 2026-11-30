// The new agent page (`features/agents/screens/NewAgentScreen.tsx`): template, rules, review, then Face ID; nothing is
// saved until the review's Face ID, and the page follows the lock to Base until the agent is live.
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { AppScreen, LoadProblem } from "../agents/frame.tsx"
import { type Landing, LockStep } from "./LockStep.tsx"
import { type ReviewProblem, ReviewStep, RulesStep } from "./ReviewStep.tsx"
import { NewAgentShell, type SavedState, TemplateStep } from "./TemplateStep.tsx"

/** Where the flow is, and how that step stands. */
export type FlowState =
  | { readonly step: "loading" | "error" }
  | { readonly step: "template"; readonly saved: SavedState }
  | { readonly step: "rules"; readonly tried: boolean }
  | { readonly step: "review"; readonly problem: ReviewProblem }
  | { readonly step: "lock"; readonly landing: Landing }

/** The page at one moment of the flow. */
export function NewAgentScreen({ state, phone = false }: { readonly state: FlowState; readonly phone?: boolean }) {
  switch (state.step) {
    case "loading":
      return (
        <AppScreen title="New agent" phone={phone}>
          <div aria-busy className="grid gap-4">
            <SkeletonBlock className="h-8 w-72" />
            <SkeletonBlock className="h-64 w-full" />
          </div>
        </AppScreen>
      )
    case "error":
      return (
        <AppScreen title="New agent" phone={phone}>
          <LoadProblem what="the stocks" />
        </AppScreen>
      )
    case "template":
      return (
        <NewAgentShell step="Start" phone={phone}>
          <TemplateStep saved={state.saved} />
        </NewAgentShell>
      )
    case "rules":
      return (
        <NewAgentShell step="Rules" phone={phone}>
          <RulesStep tried={state.tried} />
        </NewAgentShell>
      )
    case "review":
      return (
        <NewAgentShell step="Review" phone={phone}>
          <ReviewStep problem={state.problem} />
        </NewAgentShell>
      )
    case "lock":
      return (
        <NewAgentShell step={null} phone={phone}>
          <LockStep landing={state.landing} />
        </NewAgentShell>
      )
  }
}
