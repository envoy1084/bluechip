// The first step's pieces (`features/agents/components/new/TemplateStep.tsx`, `CopyByName.tsx`): its heading with
// copying a public agent by name, the starting points, the saved templates as they load, and the step's foot.
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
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
import { RadioGroup } from "@bluechip/ui/components/radio-group"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Icon } from "@bluechip/ui/icons/icon"
import { useId, useState } from "react"
import { ORIGINS } from "./examples.ts"
import { TemplateCard } from "./TemplateCard.tsx"

/** A public agent's name: a label with a dot, with or without bluechip's parent name. */
const AGENT_NAME = /^[a-z0-9-]+\.[a-z0-9-]+(\.bchip\.eth)?$/

/** Copy a public agent by its name: a button opening a dialog for the name. */
export function CopyByName() {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState("")
  const [problem, setProblem] = useState<string | null>(null)

  const copy = () => {
    if (!AGENT_NAME.test(typed.trim().toLowerCase())) {
      return setProblem("Type an agent's name, like momentum.alice.bchip.eth.")
    }
    setOpen(false)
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

/** How the saved templates are: loaded, still loading, or not loaded (the built-ins stay). */
export type SavedState = "loaded" | "loading" | "failed"

/** The first step: its heading, the starting points, the saved templates' state, and Cancel or Continue. */
export function TemplateStep(
  { saved, deleteFails = false }: { readonly saved: SavedState; readonly deleteFails?: boolean }
) {
  const [picked, setPicked] = useState("rebalancer")
  const [deleting, setDeleting] = useState(false)
  const [deleteFailed, setDeleteFailed] = useState(false)
  const origins = ORIGINS.filter((origin) => saved === "loaded" || origin.saved !== true)
  const pickedSaved = origins.find((origin) => origin.value === picked)?.saved === true

  const deleteSaved = () => {
    setDeleting(true)
    setDeleteFailed(false)
    setTimeout(() => {
      setDeleting(false)
      if (deleteFails) setDeleteFailed(true)
      else setPicked("rebalancer")
    }, 900)
  }

  return (
    <div className="grid gap-[18px]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1.5">
          <h2 className="text-2xl font-semibold tracking-[-0.03em]">What should your agent do?</h2>
          <p className="max-w-[60ch] text-[15px] text-g-600">
            Pick a starting point. You set its rules next, and it does nothing until you lock them.
          </p>
        </div>
        <CopyByName />
      </div>

      <RadioGroup
        aria-label="Agent templates"
        value={picked}
        onValueChange={(value) => {
          setDeleteFailed(false)
          setPicked(String(value))
        }}
        className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
      >
        {origins.map((origin) => <TemplateCard key={origin.value} origin={origin} />)}
      </RadioGroup>

      {saved === "loading" ? <SkeletonBlock aria-busy className="h-[86px] w-full rounded-lg sm:w-1/2" /> : null}
      {saved === "failed" ? <LoadProblem what="your saved templates" onRetry={() => {}} size="sm" /> : null}
      {deleteFailed ?
        <p role="alert" className="text-label-sm text-loss">We couldn't delete that template. Try again.</p> :
        null}

      <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2">
        <Button variant="ghost">Cancel</Button>
        <div className="flex flex-wrap items-center gap-2">
          {pickedSaved ?
            (
              <Button
                variant="ghost"
                className="text-loss hover:bg-loss-wash hover:text-loss"
                loading={deleting}
                onClick={deleteSaved}
              >
                <Icon name="trash" size={16} />Delete template
              </Button>
            ) :
            null}
          <Button>
            Continue<Icon name="arrow-right" size={16} />
          </Button>
        </div>
      </div>
    </div>
  )
}
