import { NAME_PARENT } from "@bluechip/domain/names/Name"
import { Button } from "@bluechip/ui/components/button"
import { Input } from "@bluechip/ui/components/input"
import { Icon } from "@bluechip/ui/icons/icon"
import { useNavigate } from "@tanstack/react-router"
import { useId, useState } from "react"
import { isAgentLabel } from "../../../../lib/agentLabel.ts"

/**
 * Copy a public agent by its name (`momentum.alice.bchip.eth`, or `momentum.alice`): opens the new agent's review with
 * its rules, once they check out on chain.
 */
export function CopyByName() {
  const navigate = useNavigate()
  const id = useId()
  const [typed, setTyped] = useState("")
  const [problem, setProblem] = useState<string | null>(null)

  const copy = () => {
    const name = typed.trim().toLowerCase()
    const suffix = `.${NAME_PARENT}`
    const label = name.endsWith(suffix) ? name.slice(0, -suffix.length) : name
    if (!isAgentLabel(label)) return setProblem("Type an agent's name, like momentum.alice.bchip.eth.")
    void navigate({ to: "/agents/new", search: { copy: label } })
  }

  return (
    <form
      className="grid gap-2 rounded-lg px-4 py-3.5 surface-well"
      onSubmit={(event) => {
        event.preventDefault()
        copy()
      }}
    >
      <label htmlFor={id} className="text-label font-semibold text-ink">Copy a public agent</label>
      <span className="text-label-sm text-g-600">
        Its rules are checked on chain and fitted to your account. Your copy is a lock of your own.
      </span>
      <div className="flex flex-wrap items-center gap-2">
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
          className="min-w-0 flex-[1_1_220px]"
        />
        <Button type="submit" variant="secondary" disabled={typed.trim() === ""}>
          <Icon name="copy" size={14} />Copy
        </Button>
      </div>
      {problem === null ? null : <p role="alert" className="text-label-sm text-loss">{problem}</p>}
    </form>
  )
}
