import { NAME_PARENT } from "@bluechip/domain/names/Name"
import { NameField, type NameFieldStatus } from "@bluechip/ui/bluechip/name-field"
import { NamePreview } from "@bluechip/ui/bluechip/name-preview"
import { Button } from "@bluechip/ui/components/button"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@bluechip/ui/components/dialog"
import { useAtomValue } from "@effect/atom-react/Hooks"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { useState } from "react"
import { meAtom } from "../../../../../atoms/account.ts"
import type { NameFieldState } from "../../../../../lib/nameField.ts"
import { nameFieldText } from "../../../../../lib/nameWords.ts"
import { agentLabelState } from "../../../model/agentNameLabel.ts"

/** Under your name, only your own agents can have a label already. */
export const TAKEN = "Another of your agents has this name."

const STATUS: Readonly<Record<NameFieldState["_tag"], NameFieldStatus>> = {
  idle: "idle",
  checking: "checking",
  available: "available",
  taken: "taken",
  refused: "refused",
  yours: "idle",
  unavailable: "refused"
}

/**
 * Choosing a new agent's name under yours: its card as the name will show it (its own header and butterfly, the name
 * as typed and your account it points to), then the label before `.alice.bchip.eth`, checked as you type against the
 * rules a name keeps and your other agents' names. Save keeps it for the agent's lock.
 */
export function AgentNameDialog(
  { open, onOpenChange, seed, handle, taken, initial, onChoose }: Readonly<{
    open: boolean
    onOpenChange: (open: boolean) => void
    /** The agent's art seed: its header and butterfly in the preview. */
    seed: string | null
    /** Your handle, which the agent's name goes under. */
    handle: string
    /** Your other agents' labels under it (`momentum.alice`). */
    taken: ReadonlySet<string>
    /** The label it has now. */
    initial: string
    /** Keeps or saves the label; a failure's message shows in the dialog, which stays open. */
    onChoose: (label: string) => void | Promise<void>
  }>
) {
  const [typed, setTyped] = useState(initial)
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const me = useAtomValue(meAtom)
  const address = AsyncResult.isSuccess(me) ? me.value.account.address : null
  const state = agentLabelState(typed, handle, taken)

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setTyped(initial)
          setProblem(null)
        }
        onOpenChange(next)
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Its name</DialogTitle>
          <DialogDescription>Under yours, so anyone can see whose agent it is.</DialogDescription>
        </DialogHeader>
        <DialogBody className="grid gap-4">
          {/* Its header and butterfly, drawn from its seed: what its name carries once it's locked. */}
          {seed === null || address === null ? null : (
            <NamePreview
              seed={seed}
              handle={state._tag === "idle" ? "" : state.handle}
              parent={`${handle}.${NAME_PARENT}`}
              address={address}
              placeholder="agent"
            />
          )}
          <NameField
            label="Agent's name"
            value={typed}
            onValueChange={(value) => {
              setTyped(value)
              setProblem(null)
            }}
            status={problem === null ? STATUS[state._tag] : "refused"}
            message={problem ?? (state._tag === "taken" ? TAKEN : nameFieldText(state))}
            suffix={`.${handle}.${NAME_PARENT}`}
            placeholder="momentum"
          />
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            disabled={state._tag !== "available" || state.handle === initial}
            loading={saving}
            onClick={() => {
              if (state._tag !== "available") return
              setSaving(true)
              void Promise.resolve(onChoose(state.handle)).then(
                () => onOpenChange(false),
                (error: unknown) =>
                  setProblem(error instanceof Error ? error.message : "We couldn't save that. Try again.")
              ).finally(() => setSaving(false))
            }}
          >
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
