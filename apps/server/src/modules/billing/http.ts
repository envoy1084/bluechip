import { BluechipApi } from "@bluechip/domain/Api"
import { CurrentUser } from "@bluechip/domain/Auth"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { Payments } from "./Payments.ts"

export const BillingHandlers = HttpApiBuilder.group(
  BluechipApi,
  "billing",
  Effect.fn(function*(handlers) {
    const payments = yield* Payments

    return handlers.handleAll({
      mine: () => CurrentUser.use((user) => payments.mine(user)),
      checkout: ({ payload }) => CurrentUser.use((user) => payments.checkout(user, payload)),
      confirm: ({ params, payload }) => CurrentUser.use((user) => payments.confirm(user, params.id, payload.credential))
    })
  })
)
