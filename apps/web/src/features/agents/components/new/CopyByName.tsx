import { NAME_PARENT } from "@bluechip/domain/names/Name"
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
import { Input } from "@bluechip/ui/components/input"
import { Icon } from "@bluechip/ui/icons/icon"
import { useNavigate } from "@tanstack/react-router"
import { useId, useState } from "react"
import { isAgentLabel } from "../../../../lib/agentLabel.ts"

/**
 * Copy a public agent by its name (`momentum.alice.bchip.eth`, or `momentum.alice`): a button that opens a dialog for
 * the name, then the new agent's review with its rules, once they check out on chain.
 */
export function CopyByName() {
  const navigate = useNavigate()
  const id = useId()
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState("")
  const [problem, setProblem] = useState<string | null>(null)

  const copy = () => {
    const name = typed.trim().toLowerCase()
    const suffix = `.${NAME_PARENT}`
    const label = name.endsWith(suffix) ? name.slice(0, -suffix.length) : name
    if (!isAgentLabel(label)) return setProblem("Type an agent's name, like momentum.alice.bchip.eth.")
    setOpen(false)
    void navigate({ to: "/agents/new", search: { copy: label } })
  }

  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        <Icon name="copy" size={14} />Copy a public agent
      </Button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next)
          if (!next) setProblem(null)
        }}
      >
        <DialogContent>
          <form
            className="grid gap-[18px]"
            onSubmit={(event) => {
              event.preventDefault()
              copy()
            }}
          >
            <DialogHeader>
              <DialogTitle>Copy a public agent</DialogTitle>
              <DialogDescription>
                Its rules are checked on chain and fitted to your account. Your copy is a lock of your own.
              </DialogDescription>
            </DialogHeader>
            <DialogBody className="grid gap-2">
              <label htmlFor={id} className="text-label font-semibold text-ink">Agent's name</label>
              <Input
                id={id}
                value={typed}
                placeholder="momentum.alice.bchip.eth"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                aria-invalid={problem === null ? undefined : true}
                onChange={(event) => {
                  setTyped(event.target.value)
                  setProblem(null)
                }}
              />
              {problem === null ? null : <p role="alert" className="text-label-sm text-loss">{problem}</p>}
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={typed.trim() === ""}>
                <Icon name="copy" size={14} />Copy
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
