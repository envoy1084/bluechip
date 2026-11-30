import { BluechipApi } from "@bluechip/domain/Api"
import { CurrentUser } from "@bluechip/domain/Auth"
import { Forbidden } from "@bluechip/domain/Errors"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { GasPolicy } from "./GasPolicy.ts"

// Your gas setting: the mode trades pay in, the modes offered, and this month's sponsored gas.
export const GasHandlers = HttpApiBuilder.group(
  BluechipApi,
  "gas",
  Effect.fn(function*(handlers) {
    const gas = yield* GasPolicy

    return handlers.handleAll({
      setting: () => CurrentUser.use((user) => gas.setting(user.id)),
      change: ({ payload }) =>
        CurrentUser.use((user) =>
          Effect.gen(function*() {
            const offered = (yield* gas.setting(user.id)).modes
            if (!offered.includes(payload.mode)) return yield* new Forbidden()
            return yield* gas.change(user.id, payload.mode)
          })
        )
    })
  })
)
