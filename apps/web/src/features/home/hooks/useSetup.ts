import type { User } from "@bluechip/domain/Account"
import { useAtomValue } from "@effect/atom-react/Hooks"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { activityAtom } from "../../../atoms/activity.ts"
import { agentsAtom } from "../../../atoms/agents.ts"
import { portfolioAtom } from "../../../atoms/portfolio.ts"
import { setupSteps, type Stage, stageOf, type Step } from "../model/gettingStarted.ts"

/** Where you are with bluechip, once it's known: the stage and the first steps; `undefined` while it loads. */
interface Setup {
  readonly stage: Stage
  readonly steps: ReadonlyArray<Step>
}

/**
 * Reads what you've done (money, agents, their trades) into a stage and its steps. Welcome needs only your money and
 * agents; the rest waits for your trades, so a step is never ticked wrongly. A read that fails leaves it unknown.
 */
export function useSetup(user: User | undefined): Setup | undefined {
  const portfolio = useAtomValue(portfolioAtom)
  const agents = useAtomValue(agentsAtom)
  const trades = useAtomValue(activityAtom("trades all"))

  if (user === undefined || !AsyncResult.isSuccess(portfolio) || !AsyncResult.isSuccess(agents)) return undefined

  const hasMoney = portfolio.value.value > BigInt(0)
  const partial = {
    hasMoney,
    agents: agents.value,
    agentTraded: AsyncResult.isSuccess(trades) &&
      trades.value.items.some((item) =>
        item._tag === "Trade" && item.trade.agentId !== null && item.trade.status === "filled"
      )
  }

  if (stageOf(partial) === "welcome") return { stage: "welcome", steps: setupSteps(partial) }
  if (!AsyncResult.isSuccess(trades)) return undefined

  return { stage: stageOf(partial), steps: setupSteps(partial) }
}
