import type { NotFound } from "@bluechip/domain/Errors"
import { Caller, ToolProblem } from "@bluechip/domain/tools/Caller"
import { PerformanceToolkit } from "@bluechip/domain/tools/PerformanceTools"
import * as Effect from "effect/Effect"
import { Performance } from "../performance/Performance.ts"

const asProblem = <A, R>(effect: Effect.Effect<A, NotFound | ToolProblem, R>) =>
  effect.pipe(
    Effect.catchTag("NotFound", (failure) =>
      Effect.fail(new ToolProblem({ problem: `There is no ${failure.resource} ${failure.id} for this user.` })))
  )

/** The performance tools' handlers, for the user in `Caller`: reads of the ledger, nothing else. */
export const PerformanceToolsLive = PerformanceToolkit.toLayer(Effect.gen(function*() {
  const performance = yield* Performance

  return PerformanceToolkit.of({
    getPerformance: Effect.fn("AssistantTools.getPerformance")(function*({ agentId, automationId, symbol }) {
      const caller = yield* Caller
      if ([symbol, agentId, automationId].filter((one) => one !== null).length > 1) {
        return yield* new ToolProblem({ problem: "Give at most one of symbol, agentId and automationId." })
      }
      if (symbol !== null) return yield* performance.stock(caller.id, symbol)
      if (agentId !== null) return yield* performance.agent(caller, agentId)
      if (automationId !== null) return yield* performance.automation(caller, automationId)
      return yield* performance.portfolio(caller.id)
    }, asProblem)
  })
}))
