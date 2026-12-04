import type { Agent } from "@bluechip/domain/agents/Agent"
import { TEMPLATES } from "@bluechip/domain/policies/Templates"
import type { AgentState } from "@bluechip/ui/bluechip/agent-status"
import { Button } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { AgentButterfly } from "../../../../components/AgentButterfly.tsx"
import { AgentStatePill } from "../../../../components/AgentStatePill.tsx"
import { isPausable } from "../../../../hooks/usePauseAll.ts"
import { agentDot } from "../../../../lib/agentState.ts"
import { usePauseAgent } from "../../hooks/usePauseAgent.ts"
import { useTemplateLabel } from "../../hooks/useTemplateLabel.ts"
import { dayLabel } from "../../model/fieldText.ts"
import { isTemplateId } from "../../model/templateLabel.ts"
import { AgentNameLine } from "./AgentNameLine.tsx"

/** "Rebalancer template, created 24 Aug, locked until 22 Feb"; "Custom, created 24 Aug" for one built from scratch. */
const summary = (agent: Agent, templateLabel: string): string =>
  [
    agent.template === null ? templateLabel : `${templateLabel} template`,
    `created ${dayLabel(agent.createdAt)}`,
    agent.lockedUntil === null || agent.status === "removed" ?
      null :
      agent.status === "expired" ?
      `ran out on ${dayLabel(agent.lockedUntil)}` :
      `locked until ${dayLabel(agent.lockedUntil)}`
  ].filter((part) => part !== null).join(", ")

/**
 * Who the agent is and what it's doing (when done for today, why and until when; when paused, that it won't trade),
 * with Pause or Resume in one place and Remove. Only an agent that may trade now can be paused.
 */
export function AgentHeader(
  { agent, state, limit, onRemove }: Readonly<{
    agent: Agent
    /** `undefined` until its usage and approvals have loaded. */
    state: AgentState | undefined
    /** Why it's done for today and when it starts again, while a limit stops it. */
    limit: string | null
    onRemove: () => void
  }>
) {
  const { busy, failed, pause, resume } = usePauseAgent(agent)
  const templateLabel = useTemplateLabel(agent)
  const promise = agent.status !== "removed" && agent.template !== null && isTemplateId(agent.template) ?
    TEMPLATES[agent.template].summary :
    null
  const removed = agent.status === "removed"
  const removable = agent.status === "draft" || agent.status === "active" || agent.status === "expired"
  const trading = state === "active" || state === "stopped" || state === "needs-approval" ||
    (state === "sending" && agent.status === "updating")
  const resumable = agent.paused && isPausable(agent)

  return (
    <section className="flex flex-wrap items-center gap-4 rounded-lg bg-white p-5 shadow-e2">
      <AgentButterfly
        agentId={agent.id}
        size="xl"
        {...(state === undefined ? {} : { status: agentDot(state) })}
        removed={removed}
        className="self-start"
      />
      <div className="grid min-w-0 flex-[1_1_260px] gap-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="truncate text-[22px] font-semibold tracking-[-0.025em]">{agent.name}</h2>
          <AgentStatePill state={state} />
        </div>
        {removed ? null : <AgentNameLine agent={agent} />}
        <span className="text-label-sm text-pretty text-g-500">{summary(agent, templateLabel)}</span>
        {promise === null ? null : <span className="text-[13.5px] text-g-700">{promise}</span>}
        {state === "stopped" && limit !== null ? <span className="text-label-sm text-g-600">{limit}</span> : null}
        {agent.paused && !removed ?
          <span className="text-label-sm text-g-600">It won't trade until you resume it. Nothing was sold.</span> :
          null}
        {failed ?
          (
            <p role="alert" className="text-label text-loss">
              We couldn't {agent.paused ? "resume" : "pause"} it just now. Try again.
            </p>
          ) :
          null}
      </div>
      {removed ? null : (
        <div className="flex flex-wrap items-center gap-2">
          {resumable || (trading && !agent.paused) ?
            (
              // One button for both, so pressing it keeps focus and the header doesn't move.
              <Button
                variant={resumable ? "primary" : "secondary"}
                size="sm"
                loading={busy}
                focusableWhenDisabled
                onClick={() => void (resumable ? resume() : pause())}
              >
                <Icon name={resumable ? "play" : "pause"} size={14} />
                {resumable ? "Resume" : "Pause"}
              </Button>
            ) :
            null}
          {removable ?
            (
              <Button
                variant="ghost"
                size="sm"
                className="text-loss hover:bg-loss-wash hover:text-loss"
                onClick={onRemove}
              >
                <Icon name="trash" size={14} />Remove
              </Button>
            ) :
            null}
        </div>
      )}
    </section>
  )
}
