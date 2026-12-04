import type { Agent } from "@bluechip/domain/agents/Agent"
import type { RequestId } from "@bluechip/domain/Ids"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import type { CopyPreview } from "@bluechip/domain/policies/Copy"
import { configOf } from "@bluechip/domain/policies/Policy"
import { AGGREGATORS, OFFERED_AGGREGATORS, type Venue, venues } from "@bluechip/domain/policies/Venues"
import { CopyBanner } from "@bluechip/ui/bluechip/copy-banner"
import { Erc8004Option } from "@bluechip/ui/bluechip/erc8004"
import { PasskeyButton } from "@bluechip/ui/bluechip/passkey-button"
import { Alert, AlertDescription } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { useAtomSet } from "@effect/atom-react/Hooks"
import { useStore } from "@tanstack/react-form"
import { type ReactNode, useState } from "react"
import { LimitSlot } from "../../../../components/LimitSlot.tsx"
import { useAgentSeed } from "../../../../hooks/useAgentSeed.ts"
import { LISTING_EXPLAINER } from "../../../../lib/erc8004.ts"
import { network } from "../../../../lib/network.ts"
import { createAgentAtom, lockAgentAtom } from "../../atoms/agents.ts"
import type { AgentFormApi, SpecChecking } from "../../hooks/useAgentForm.ts"
import { useAgentSigning } from "../../hooks/useAgentSigning.ts"
import { useFutureAgentName } from "../../hooks/useFutureAgentName.ts"
import { copyChangeText } from "../../model/copyWords.ts"
import { type Origin, originLabel, originTemplate } from "../../model/origin.ts"
import { SaveTemplate } from "../SaveTemplate.tsx"
import { AgentAtAGlance } from "../spec/AgentAtAGlance.tsx"
import { CheckAlerts } from "../spec/CheckAlerts.tsx"
import { AgentNameDialog } from "./review/AgentNameDialog.tsx"
import { Facts } from "./review/Facts.tsx"
import { NameCard } from "./review/NameCard.tsx"
import { WorstCase } from "./review/WorstCase.tsx"

// The venues this network's agents can't trade on: paper money offers Aerodrome alone.
const NOT_OFFERED: ReadonlyArray<Venue> = network === "sepolia" ?
  AGGREGATORS :
  AGGREGATORS.filter((venue) => !OFFERED_AGGREGATORS.includes(venue))

/**
 * Step three: its name, the agent as bluechip reads it (the form's spec check), the automations it comes with, the
 * worst it could do, and Face ID to lock it. Creating it saves a draft first, so a cancelled Face ID locks that same
 * draft on the next try.
 */
export function ReviewStep(
  {
    form,
    checking,
    onRetry,
    origin,
    nameOf,
    draft,
    requestId,
    onDraft,
    onSent,
    onEdit,
    editProblem,
    automations,
    copiedFrom = null
  }: Readonly<{
    form: AgentFormApi
    checking: SpecChecking
    onRetry: () => void
    origin: Origin
    nameOf: (symbol: StockSymbol) => string
    /** The draft saved by an earlier try, if Face ID didn't finish it. */
    draft: Agent | null
    requestId: RequestId
    onDraft: (agent: Agent) => void
    onSent: (agent: Agent) => void
    onEdit: () => void
    /** Why going back to the rules didn't work. */
    editProblem: string | null
    /** The automations its template comes with. */
    automations: ReactNode
    /** The public agent it copies, with what copying changed. */
    copiedFrom?: CopyPreview | null
  }>
) {
  const create = useAtomSet(createAgentAtom, { mode: "promise" })
  const lock = useAtomSet(lockAgentAtom, { mode: "promise" })
  const { signing, sign } = useAgentSigning()
  const { name, spec } = useStore(form.store, (state) => state.values)
  const nameValid = useStore(form.store, (state) => state.fieldMeta.name?.errors.length === 0)
  // A label chosen for its name, else the one its name makes.
  const [nameLabel, setNameLabel] = useState<string | null>(null)
  const [choosingName, setChoosingName] = useState(false)
  const { nextSeed } = useAgentSeed()
  const future = useFutureAgentName(name.trim() || originLabel(origin), nameLabel)
  const futureName = future?.name ?? null
  // Off until ticked; offered only with a name of your own, since a listing names the agent.
  const [listOnErc8004, setListOnErc8004] = useState(false)

  const ready = checking.status === "checked" && checking.check.problems.length === 0 && nameValid

  const prepare = async () => {
    if (draft !== null) {
      return lock({ params: { id: draft.id }, payload: { requestId: crypto.randomUUID() as RequestId } })
    }
    const request = await create({
      payload: {
        requestId,
        name: name.trim(),
        template: originTemplate(origin),
        spec,
        ...(copiedFrom === null ? {} : { copiedFrom: copiedFrom.from }),
        ...(listOnErc8004 && futureName !== null ? { listOnErc8004: true } : {}),
        ...(nameLabel === null || future === null ? {} : { nameLabel })
      }
    })
    onDraft(request.agent)
    return request
  }

  return (
    <div className="grid items-start gap-[18px] lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
      <div className="grid min-w-0 gap-3">
        {copiedFrom === null ? null : (
          <CopyBanner
            from={copiedFrom.from}
            changes={copiedFrom.changes.map((change) =>
              copyChangeText(change, {
                kept: configOf(copiedFrom.spec.policies, venues)?.venues ?? ["pools"],
                notOffered: NOT_OFFERED
              })
            )}
          />
        )}
        <NameCard
          form={form}
          spec={spec}
          avatarId={draft?.id}
          saved={draft !== null}
          futureName={futureName}
          {...(draft === null && future !== null ? { onEditName: () => setChoosingName(true) } : {})}
        />
        {future === null ?
          null :
          (
            <AgentNameDialog
              seed={nextSeed}
              open={choosingName}
              onOpenChange={setChoosingName}
              handle={future.handle}
              taken={future.taken}
              initial={future.label}
              onChoose={setNameLabel}
            />
          )}

        {futureName === null || draft !== null ?
          null :
          <Erc8004Option checked={listOnErc8004} onCheckedChange={setListOnErc8004} explainer={LISTING_EXPLAINER} />}

        <AgentAtAGlance spec={spec} nameOf={nameOf} />

        {automations}

        <div className="flex flex-wrap items-center gap-2 px-0.5">
          <SaveTemplate spec={spec} basedOn={originTemplate(origin)} defaultName={name.trim() || originLabel(origin)} />
        </div>
      </div>

      <div className="grid min-w-0 gap-3 lg:sticky lg:top-[76px]">
        <WorstCase spec={spec} nameOf={nameOf} />
        <Facts spec={spec} />

        <CheckAlerts checking={checking} onRetry={onRetry} />
        <LimitSlot limits={["agents.max", "sessions.installsPerMonth"]} />
        {signing.status === "failed" && !signing.limited && (
          <Alert variant="destructive">
            <AlertDescription>{signing.message}</AlertDescription>
          </Alert>
        )}
        {editProblem !== null && (
          <Alert variant="destructive">
            <AlertDescription>{editProblem}</AlertDescription>
          </Alert>
        )}

        {/* Right under what it locks, so the decision and its button sit together. */}
        <PasskeyButton
          disabled={!ready}
          doneLabel="Sent"
          errorMessage={null}
          className="w-full"
          onAuthenticate={async () => onSent(await sign(prepare))}
        >
          Lock these rules with Face ID
        </PasskeyButton>
        <Button variant="ghost" className="w-full" onClick={onEdit}>
          <Icon name="arrow-left" size={16} />Back to rules
        </Button>
      </div>
    </div>
  )
}
