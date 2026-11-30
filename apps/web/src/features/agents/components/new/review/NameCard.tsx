import { AgentName, MAX_NAME_LENGTH } from "@bluechip/domain/agents/Agent"
import type { AgentSpec } from "@bluechip/domain/policies/AgentSpec"
import { configOf } from "@bluechip/domain/policies/Policy"
import { rebalance } from "@bluechip/domain/policies/Rebalance"
import { AgentAvatar } from "@bluechip/ui/bluechip/agent-avatar"
import { Input } from "@bluechip/ui/components/input"
import { cn } from "@bluechip/ui/lib/cn"
import * as Schema from "effect/Schema"
import { useId } from "react"
import type { AgentFormApi } from "../../../hooks/useAgentForm.ts"
import { TargetMixBar } from "../../spec/TargetMixBar.tsx"

/**
 * Its name, validated as you type with the domain's `AgentName` (trimmed first, as it's saved), with its avatar and,
 * for a rebalancer, its target mix. A draft already saved keeps its name.
 */
export function NameCard(
  { form, spec, avatarId, saved, note }: Readonly<{
    form: AgentFormApi
    spec: AgentSpec
    /** The draft's id once saved, so the avatar stays the same. */
    avatarId: string | undefined
    saved: boolean
    /** What it is while its name is fine: "Stock picker, runs for 90 days once locked." */
    note: string
  }>
) {
  const nameId = useId()
  const targets = configOf(spec.policies, rebalance)?.targets
  const nameSchema = Schema.toStandardSchemaV1(Schema.Trim.pipe(Schema.decodeTo(AgentName)))

  return (
    <div className="overflow-hidden rounded-lg bg-white shadow-e2">
      <form.Field name="name" validators={{ onMount: nameSchema, onChange: nameSchema }}>
        {(field) => {
          const problem = field.state.meta.errors[0]?.message
          return (
            <div className="grid gap-1.5 px-[18px] py-4">
              <label htmlFor={nameId} className="text-label-sm font-semibold text-g-500">Name</label>
              <div className="flex items-center gap-3">
                <AgentAvatar agentId={avatarId ?? field.state.value} size="lg" />
                <Input
                  id={nameId}
                  value={field.state.value}
                  maxLength={MAX_NAME_LENGTH}
                  autoComplete="off"
                  disabled={saved}
                  aria-invalid={problem === undefined ? undefined : true}
                  aria-describedby={`${nameId}-note`}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.currentTarget.value)}
                  className="min-w-0 flex-1 text-[16px] font-semibold"
                />
              </div>
              <p
                id={`${nameId}-note`}
                className={cn("text-label-sm text-g-500", problem !== undefined && "font-medium text-loss")}
              >
                {problem ?? (saved ? "Saved with its draft. Edit the rules to change it." : note)}
              </p>
            </div>
          )
        }}
      </form.Field>

      {targets === undefined ? null : (
        <div className="px-[18px] pb-4">
          <TargetMixBar targets={targets} />
        </div>
      )}
    </div>
  )
}
