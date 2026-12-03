// "Agents: make, change, pause and remove": everything chat does to an agent, in order. One drafted from your words,
// edited and locked, then the other drafts (without automations, one left out, being locked); its limits changed
// tighter and looser, a change on its way, renewed (running and run out) and removed (running, on its way, a draft);
// pausing, resuming, pausing every agent and saving a template, each waiting, confirmed and dismissed.
import type { Agent } from "@bluechip/domain/agents/Agent"
import type { Card, CardStatus } from "@bluechip/domain/assistant/Card"
import type { CastAgent } from "../../../cast.ts"
import { agentFor, type CardKind } from "../../cards.ts"
import { draftAgentCard, policyChangeCard } from "../../cards/agentCards.ts"
import { draftedAgent } from "../../castRecords.ts"
import { getAgent, listTemplates } from "../../reads.ts"
import { say, shows, type ThreadContext, type Turn } from "../../rounds.ts"
import { cardTurn } from "./cardTurns.ts"
import { createAgentInChat } from "./createAgent.ts"
import { editLimits } from "./editLimits.ts"

const EVERY_STATE: ReadonlyArray<CardStatus> = ["pending", "applied", "dismissed"]

export const agentActions = (context: ThreadContext): ReadonlyArray<Turn> => {
  const { mint } = context
  const agent = agentFor(mint, null)
  const drafted = (name: string, status: Agent["status"], template: CastAgent["template"] = "weeklyBuyer") =>
    draftedAgent(mint, { name, template, preset: "balanced", stocks: ["AAPL", "MSFT"], targets: [] }, status)
  // The agent as it is now, so a change of its rules compares against the rules it has.
  const live = (status: Agent["status"]) =>
    draftedAgent(
      mint,
      {
        name: agent.name,
        template: agent.template,
        preset: agent.preset,
        stocks: agent.stocks,
        targets: agent.targets
      },
      status
    )
  const leftOut = (shown: Card): Card =>
    shown._tag !== "DraftAgent" ? shown : {
      ...shown,
      automations: (shown.automations ?? []).map((one, index) => index === 0 ? one : { ...one, kept: false })
    }
  const card = (you: string, lead: string, name: string, shown: Card): Turn => ({
    you,
    rounds: [[say(lead), shows(mint, name, {}, shown)]]
  })
  const everyState = (you: string, kind: CardKind) =>
    cardTurn(context, you, EVERY_STATE.map((status) => [kind, status]))

  return [
    {
      you: "Which templates can I start from?",
      rounds: [[listTemplates(mint)], [
        say(
          "Four built in:\n\n- **Rebalancer**: keeps a target mix.\n- **Stock picker**: buys and sells a few stocks.\n" +
            "- **Weekly buyer**: buys on a schedule.\n- **Stop-loss guard**: only sells, to protect what you hold."
        )
      ]]
    },
    ...createAgentInChat(context),
    card(
      "Draft a picker for Apple and Microsoft, no automations",
      "Here it is. It trades only when you or the assistant ask.",
      "draftAgent",
      draftAgentCard(mint, drafted("Duo picker", "draft", "stockPicker"))
    ),
    card(
      "A weekly buyer for both, but only Apple's buy",
      "I left Microsoft's weekly buy out. Switch it back on before you lock it if you change your mind.",
      "draftAgent",
      leftOut(draftAgentCard(mint, drafted("Weekly pair", "draft")))
    ),
    card(
      "Lock it",
      "It's going onchain now, usually a few seconds.",
      "draftAgent",
      draftAgentCard(mint, drafted("Steady duo", "locking"))
    ),
    {
      you: `What can ${agent.name} do?`,
      rounds: [[getAgent(mint, agent)], [say(`Here's ${agent.name} as it runs today.`)]]
    },
    ...editLimits(context),
    card(
      `${agent.name} ran out. Renew it`,
      "Renewing locks the same rules with a new key for 90 more days.",
      "renewAgent",
      policyChangeCard(mint, agent, live("expired"), "renew")
    ),
    card(
      "Is the removal done?",
      "It's on its way to Base, usually a few seconds.",
      "removeAgent",
      policyChangeCard(mint, agent, live("removing"), "remove")
    ),
    card(
      "Delete my old draft",
      "Done. It was never locked, so there was nothing to sign.",
      "removeAgent",
      policyChangeCard(mint, agent, drafted("Old draft", "draft"), "remove")
    ),
    everyState(`Pause ${agent.name}`, "pauseAgent"),
    everyState(`Resume ${agent.name}`, "resumeAgent"),
    everyState("Pause every agent", "pauseAll"),
    everyState(`Save ${agent.name}'s rules as a template`, "saveTemplate")
  ]
}
