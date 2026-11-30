import { BluechipApi } from "@bluechip/domain/Api"
import { CurrentUser } from "@bluechip/domain/Auth"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { Entitlements } from "./Entitlements.ts"

// Your plan: its entitlements, overrides, and each meter used, its limit and when it resets.
export const PlansHandlers = HttpApiBuilder.group(
  BluechipApi,
  "plans",
  Effect.fn(function*(handlers) {
    const entitlements = yield* Entitlements
    return handlers.handleAll({ mine: () => CurrentUser.use((user) => entitlements.usage(user.id)) })
  })
)
