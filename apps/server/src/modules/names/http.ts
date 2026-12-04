import { BluechipApi } from "@bluechip/domain/Api"
import { CurrentUser } from "@bluechip/domain/Auth"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { Names } from "./Names.ts"

// Your name under bchip.eth: check a handle, suggestions, yours, claim or change it, release it.
export const NamesHandlers = HttpApiBuilder.group(
  BluechipApi,
  "names",
  Effect.fn(function*(handlers) {
    const names = yield* Names

    return handlers.handleAll({
      check: ({ query }) => names.check(query.handle),
      suggest: () => CurrentUser.use((user) => names.suggest(user.id).pipe(Effect.map((handles) => ({ handles })))),
      mine: () => CurrentUser.use((user) => names.mine(user.id)),
      claim: ({ payload }) => CurrentUser.use((user) => names.claim(user.id, payload.handle)),
      release: () => CurrentUser.use((user) => names.release(user.id))
    })
  })
)
