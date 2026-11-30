import { BluechipApi } from "@bluechip/domain/Api"
import { CurrentUser } from "@bluechip/domain/Auth"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { Exports } from "./Exports.ts"

// Exports of your history, and their download links.
export const ExportsHandlers = HttpApiBuilder.group(
  BluechipApi,
  "exports",
  Effect.fn(function*(handlers) {
    const exportsOf = yield* Exports
    return handlers.handleAll({
      create: ({ payload }) => CurrentUser.use((user) => exportsOf.create(user.id, payload)),
      list: () => CurrentUser.use((user) => exportsOf.list(user.id)),
      export: ({ params }) => CurrentUser.use((user) => exportsOf.find(user.id, params.id))
    })
  })
)
