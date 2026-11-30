import { AccountToolkit } from "@bluechip/domain/tools/AccountTools"
import { Caller, ToolProblem } from "@bluechip/domain/tools/Caller"
import * as Effect from "effect/Effect"
import { GasPolicy } from "../gas/GasPolicy.ts"
import { IntentStore } from "../intents/IntentStore.ts"
import { Entitlements } from "../plans/Entitlements.ts"

/** The account tools' handlers, for the user in `Caller`: reads of routes, gas and the plan, nothing else. */
export const AccountToolsLive = AccountToolkit.toLayer(Effect.gen(function*() {
  const intents = yield* IntentStore
  const gas = yield* GasPolicy
  const entitlements = yield* Entitlements

  return AccountToolkit.of({
    getIntentRoute: Effect.fn("AssistantTools.getIntentRoute")(function*({ intentId }) {
      const caller = yield* Caller
      return yield* intents.plan(caller, intentId).pipe(
        Effect.mapError(() =>
          new ToolProblem({ problem: `Intent ${intentId} has no route yet, or isn't this user's.` })
        )
      )
    }),
    getGasSetting: Effect.fn("AssistantTools.getGasSetting")(function*() {
      return yield* gas.setting((yield* Caller).id)
    }),
    getLimits: Effect.fn("AssistantTools.getLimits")(function*() {
      return yield* entitlements.usage((yield* Caller).id)
    })
  })
}))
