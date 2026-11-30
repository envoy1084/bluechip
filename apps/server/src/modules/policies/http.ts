import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import { BluechipApi } from "@bluechip/domain/Api"
import { CurrentUser } from "@bluechip/domain/Auth"
import { catalogInfo, complete, specCheck } from "@bluechip/domain/policies/Catalog"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { SavedTemplates } from "./SavedTemplates.ts"

export const PoliciesHandlers = HttpApiBuilder.group(
  BluechipApi,
  "policies",
  Effect.fn(function*(handlers) {
    const templates = yield* SavedTemplates
    const { stocks } = yield* ChainDeployment

    return handlers.handleAll({
      catalog: () => Effect.succeed(catalogInfo()),
      templates: () => CurrentUser.use((user) => templates.list(user)),
      saveTemplate: ({ payload }) => CurrentUser.use((user) => templates.save(user, payload)),
      deleteTemplate: ({ params }) => CurrentUser.use((user) => templates.remove(user, params.id)),
      check: ({ payload }) =>
        Effect.succeed(specCheck(
          complete(payload.spec),
          payload.before === null ? null : complete(payload.before),
          (symbol) => stocks.find((stock) => stock.symbol === symbol)?.name ?? symbol
        ))
    })
  })
)
