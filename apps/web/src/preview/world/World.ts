// The made-up world: one slice per part of the app, each built from the scenario's cast at the moment the tab opened.
import { type AccountSlice, makeAccount } from "./account.ts"
import { type AgentsSlice, makeAgents } from "./agents.ts"
import { type AssistantSlice, makeAssistant } from "./assistant.ts"
import type { Cast } from "./cast.ts"
import { makeMarket, type MarketSlice } from "./market.ts"
import { makeNames, nameAgents, type NamesSlice } from "./names.ts"
import { makePlan, type PlanSlice } from "./plan.ts"
import { settleGas } from "./usage.ts"

export interface World {
  readonly cast: Cast
  /** When the tab opened: every made-up time counts back from it. */
  readonly now: Date
  readonly account: AccountSlice
  readonly market: MarketSlice
  readonly agents: AgentsSlice
  readonly assistant: AssistantSlice
  readonly plan: PlanSlice
  readonly names: NamesSlice
}

/** The world of `cast` as of `now`. */
export const makeWorld = (cast: Cast, now: Date): World => {
  // The agents' journals and usage are told from the market's trades, so every page counts the same ones.
  const market = makeMarket(cast, now)
  const plan = makePlan(cast, now)
  const world: World = {
    cast,
    now,
    account: makeAccount(cast, now, plan),
    market,
    agents: makeAgents(cast, now, market),
    assistant: makeAssistant(cast, now),
    plan,
    names: makeNames(cast, now)
  }
  nameAgents(world.names, cast, world.agents.agents)
  // The trades made before the tab opened paid their gas in order, as the month's sponsored gas ran out.
  settleGas(world, now.getTime())
  return world
}
