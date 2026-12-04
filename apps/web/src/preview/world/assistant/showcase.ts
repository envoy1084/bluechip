// The showcase conversations: one chat per family of the chat's UI (agents, an agent's trades, your own trades,
// rebalancing, automations, results and news, look-ups, names, memory, errors, answers), each card in every state in the
// order it happens, and chats about some of the cast's agents, so every card can be reviewed in context, in every
// scenario with money. A person who just started also has their first few chats. A new person has none: their chat is
// the start screen.
import type { AgentId } from "@bluechip/domain/Ids"
import type { Cast, CastAgent, ScenarioId } from "../cast.ts"
import type { Script } from "./threads.ts"
import { agentChat } from "./threads/showcase/agentChat.ts"
import { agentActions } from "./threads/showcase/agents.ts"
import { everyAutomationCard } from "./threads/showcase/automations.ts"
import { errorsAndLimits } from "./threads/showcase/errors.ts"
import { longAnswers } from "./threads/showcase/markdown.ts"
import { memoryAndPreferences } from "./threads/showcase/memory.ts"
import { namesInChat } from "./threads/showcase/names.ts"
import { researchAndNews } from "./threads/showcase/news.ts"
import { portfolioAndPerformance } from "./threads/showcase/portfolio.ts"
import { rebalancing } from "./threads/showcase/rebalance.ts"
import { resultGallery } from "./threads/showcase/resultGallery.ts"
import { quickQuestions } from "./threads/showcase/short.ts"
import { everyToolRow } from "./threads/showcase/tools.ts"
import { agentTrades, yourTrades } from "./threads/showcase/trades.ts"
import { firstAgent, howToStart, whatDidItBuy } from "./threads/starter.ts"

interface Showcase {
  readonly title: string
  readonly agentId: AgentId | null
  readonly hoursAgo: number
  readonly script: Script
}

// One thread per family, each in order from start to end, never every card in one.
const FAMILIES = {
  agents: { title: "Agents: make, change, pause and remove", script: agentActions },
  agentTrades: { title: "An agent's trades, every state", script: agentTrades },
  yourTrades: { title: "My own trades: one, several, a plan", script: yourTrades },
  rebalance: { title: "Rebalance my portfolio", script: rebalancing },
  automations: { title: "Automations: new, changed, paused", script: everyAutomationCard },
  portfolio: {
    title: "How am I doing? Results and news",
    script: (context) => [...portfolioAndPerformance(context), ...researchAndNews(context)]
  },
  lookups: {
    title: "Everything you can look up",
    script: (context) => [...everyToolRow(context), ...resultGallery(context)]
  },
  names: { title: "Names: send to one, copy an agent", script: namesInChat },
  memory: { title: "What you remember about me", script: memoryAndPreferences },
  errors: { title: "When things go wrong", script: errorsAndLimits },
  answers: {
    title: "Quick questions and long answers",
    script: (context) => [...quickQuestions(context), ...longAnswers(context)]
  }
} as const satisfies Record<string, Omit<Showcase, "agentId" | "hoursAgo">>

type Family = keyof typeof FAMILIES

/** Every family, newest first from `start` hours ago, a few hours apart. */
const everyFamily = (start: number, step: number): ReadonlyArray<readonly [Family, number]> =>
  (Object.keys(FAMILIES) as Array<Family>).map((family, index) => [family, start + index * step])

const EARLY: ReadonlyArray<Omit<Showcase, "agentId">> = [
  { title: "What did my agent buy?", hoursAgo: 2, script: whatDidItBuy },
  { title: "Make a careful agent", hoursAgo: 26, script: firstAgent },
  { title: "How do I start?", hoursAgo: 40, script: howToStart }
]

const PLAN: Readonly<
  Record<Exclude<ScenarioId, "newPerson">, {
    readonly early: ReadonlyArray<Omit<Showcase, "agentId">>
    readonly families: ReadonlyArray<readonly [Family, hoursAgo: number]>
    readonly agents: ReadonlyArray<readonly [CastAgent["state"], hoursAgo: number]>
  }>
> = {
  starter: { early: EARLY, families: everyFamily(0.3, 3), agents: [["active", 30]] },
  typical: { early: [], families: everyFamily(0.5, 6), agents: [["active", 120], ["asking", 200]] },
  heavy: {
    early: [],
    families: everyFamily(0.2, 7),
    agents: [["paused", 120], ["updating", 200], ["draft", 300], ["expired", 400], ["locking", 600]]
  }
}

/** The showcase conversations of `cast`'s scenario. */
export const showcasesOf = (cast: Cast): ReadonlyArray<Showcase> => {
  if (cast.scenario === "newPerson") return []
  const plan = PLAN[cast.scenario]

  return [
    ...plan.early.map((entry) => ({
      ...entry,
      agentId: entry.script === firstAgent ? cast.agents[0]?.id ?? null : null
    })),
    ...plan.families.map(([family, hoursAgo]) => ({ ...FAMILIES[family], agentId: null, hoursAgo })),
    ...plan.agents.flatMap(([state, hoursAgo]) => {
      const agent = cast.agents.find((candidate) => candidate.state === state)
      return agent === undefined ?
        [] :
        [{ title: `${agent.name}: how it's doing`, agentId: agent.id, hoursAgo, script: agentChat(agent) }]
    })
  ]
}
