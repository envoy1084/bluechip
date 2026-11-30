// Changing an agent's rules (`features/agents/screens/EditAgentScreen.tsx` and `components/edit/`): the rules marked
// against the ones in force, the change reviewed, then locked with Face ID as a new session. Only an active agent's
// rules can change. The app reads the new rules back as the agent at a glance (`agent-glance`); the kit leaves it out.
import { Outcome } from "@bluechip/ui/bluechip/outcome"
import { PasskeyButton } from "@bluechip/ui/bluechip/passkey-button"
import { Button } from "@bluechip/ui/components/button"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Icon } from "@bluechip/ui/icons/icon"
import { RulesForm } from "../agent-builder/RulesForm.tsx"
import { ChangeRows, CHANGES } from "./ChangeRows.tsx"
import { AgentIcon } from "./DetailScreen.tsx"
import { NIMBUS, RIDGE } from "./examples.ts"
import { AppScreen, faceId, IllustratedEmpty, LoadProblem } from "./frame.tsx"

/** The edit page in one of its steps. */
export type EditState = "rules" | "review" | "locking" | "failed" | "notChangeable" | "loading" | "error"

/** The change as bluechip reads it: each policy that moves, tighter or looser, and Face ID to lock it. */
export function ChangeReview() {
  return (
    <div className="mx-auto grid w-full max-w-[640px] gap-3">
      <div className="overflow-hidden rounded-lg bg-white shadow-e2">
        <div className="flex items-start justify-between gap-3 border-b border-g-100 px-[18px] py-4">
          <div className="grid">
            <h3 className="text-[17px] font-semibold tracking-[-0.015em]">Edit rules</h3>
            <span className="text-label-sm text-g-500">2 tighter, 1 looser</span>
          </div>
          <Button variant="ghost" size="icon-sm" aria-label="Back to the rules">
            <Icon name="close" size={16} />
          </Button>
        </div>
        <ChangeRows changes={CHANGES} />
        <p className="flex items-start gap-1.5 border-t border-g-100 bg-[#fafafb] px-[18px] py-3.5 text-label text-g-600">
          <Icon name="info" size={14} className="mt-0.5 shrink-0" />
          Overall this gives {NIMBUS.name}{" "}
          more room. Every change is locked on Base with Face ID and applies once it lands.
        </p>
      </div>
      <PasskeyButton size="lg" doneLabel="Sent" onAuthenticate={faceId} className="w-full">
        Lock new rules with Face ID
      </PasskeyButton>
      <Button variant="ghost" className="w-full">
        <Icon name="arrow-left" size={16} />Back to rules
      </Button>
    </div>
  )
}

function Body({ state }: { readonly state: EditState }) {
  switch (state) {
    case "rules":
      return (
        <div className="grid items-start gap-[18px]">
          <RulesForm before />
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-ink/7 pt-4">
            <Button variant="ghost">Cancel</Button>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="ghost">Undo changes</Button>
              <Button>
                Review changes<Icon name="arrow-right" size={16} />
              </Button>
            </div>
          </div>
        </div>
      )
    case "review":
      return <ChangeReview />
    case "locking":
    case "failed":
      return (
        <div className="mx-auto w-full max-w-[460px] rounded-lg bg-white px-6 py-7 shadow-e2">
          {state === "locking" ?
            (
              <Outcome
                tone="pending"
                size="page"
                title={`Locking ${NIMBUS.name}'s new rules`}
                description="Its old rules apply until Base takes the new ones, in a couple of seconds."
              />
            ) :
            (
              <Outcome
                tone="failure"
                size="page"
                title={`${NIMBUS.name}'s new rules weren't locked`}
                description={`Base didn't take the change, so ${NIMBUS.name}'s old rules still apply.`}
                actions={
                  <PasskeyButton size="lg" doneLabel="Sent" onAuthenticate={faceId} className="w-full max-w-[340px]">
                    Lock again with Face ID
                  </PasskeyButton>
                }
              />
            )}
        </div>
      )
    case "notChangeable":
      return (
        <IllustratedEmpty
          illustration="lock"
          size={120}
          title="Its rules ran out"
          action={<Button variant="secondary">Back to {RIDGE.name}</Button>}
        >
          Its session ended, so it can't trade. Renew it with Face ID first, then you can change its rules.
        </IllustratedEmpty>
      )
    case "loading":
      return (
        <div aria-busy className="grid gap-4">
          <SkeletonBlock className="h-8 w-72" />
          <SkeletonBlock className="h-64 w-full" />
        </div>
      )
    case "error":
      return <LoadProblem what="this agent" />
  }
}

/** The edit page: its top bar names the agent with its butterfly; the rules step is wide, the rest narrow. */
export function EditAgentScreen({ state, phone = false }: { readonly state: EditState; readonly phone?: boolean }) {
  const agent = state === "notChangeable" ? RIDGE : NIMBUS
  const loaded = state !== "loading" && state !== "error"

  return (
    <AppScreen
      title="Edit rules"
      {...(loaded ? { icon: <AgentIcon agent={agent} />, sub: `Agents / ${agent.name}` } : {})}
      width={state === "rules" ? "wide" : "default"}
      phone={phone}
    >
      <Body state={state} />
    </AppScreen>
  )
}
