// An agent's Automations tab (`features/automations/components/AgentAutomations.tsx`): how its automations stand, and
// each as a row, with the way to a new one while it can take them.
import type { ExampleAgent } from "../agents/examples.ts"
import { PageSection } from "../agents/frame.tsx"
import { AUTOMATIONS } from "./examples.ts"
import { AutomationRows, AutomationsOverview } from "./ListRows.tsx"
import { NewAutomationButton, NoAutomations } from "./ListScreen.tsx"

/** The tab for `agent`; `open` while it can take automations (it runs). */
export function AgentAutomations({ agent, open }: { readonly agent: ExampleAgent; readonly open: boolean }) {
  const rows = AUTOMATIONS.filter((automation) =>
    "agent" in automation.trader && automation.trader.agent.id === agent.id
  )

  return (
    <PageSection
      title="Automations"
      description={`What starts ${agent.name} trading on its own, and how each run went.`}
      actions={open ? <NewAutomationButton size="xs" /> : undefined}
    >
      {rows.length === 0 || !open ?
        (
          <NoAutomations {...(open ? { actions: <NewAutomationButton size="md" /> } : {})}>
            {open ?
              `Have ${agent.name} trade on a schedule, a price move or the news, always inside its rules.` :
              `${agent.name} can take automations once it runs.`}
          </NoAutomations>
        ) :
        (
          <>
            <AutomationsOverview compact />
            <AutomationRows rows={rows} showTrader={false} />
          </>
        )}
    </PageSection>
  )
}
