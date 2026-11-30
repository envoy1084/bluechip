// Preview mode's mock API for one scenario, called through the API's typed client: every answer the mock gives is
// decoded with `BluechipApi`'s own schemas, as the web app decodes them.
import { BluechipApi } from "@bluechip/domain/Api"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as HttpApiClient from "effect/http-api/HttpApiClient"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as Layer from "effect/Layer"
import { ACTIONS } from "../../src/preview/panel/actions.ts"
import { mockApi } from "../../src/preview/server/MockApi.ts"
import { PreviewStore } from "../../src/preview/store.ts"
import type { ScenarioId } from "../../src/preview/world/cast.ts"

const clientOf = HttpApiClient.make(BluechipApi, { baseUrl: "http://preview.test" })

/** A scenario's preview store, and a typed client of its mock API. */
export class PreviewApi extends Context.Service<PreviewApi, {
  readonly store: PreviewStore
  readonly client: Effect.Success<typeof clientOf>
}>()("@bluechip/web/test/PreviewApi") {
  static readonly layer = (scenario: ScenarioId) =>
    Layer.effect(
      PreviewApi,
      Effect.gen(function*() {
        const store = new PreviewStore(scenario, ACTIONS)
        const api = yield* Effect.acquireRelease(
          Effect.sync(() => mockApi(store)),
          (api) => Effect.promise(() => api.dispose())
        )
        const fetch: typeof globalThis.fetch = (input, init) => api.handler(new Request(input, init))
        const client = yield* clientOf.pipe(
          Effect.provide(FetchHttpClient.layer),
          Effect.provideService(FetchHttpClient.Fetch, fetch)
        )
        return { store, client }
      })
    )
}

/** Every item of a paged list, following `nextPageToken` from the first page. */
export const everyPage = <A, E, R>(
  page: (pageToken: string | undefined) => Effect.Effect<
    { readonly items: ReadonlyArray<A>; readonly nextPageToken: string | null },
    E,
    R
  >
): Effect.Effect<Array<A>, E, R> =>
  Effect.gen(function*() {
    const items: Array<A> = []
    let token: string | undefined = undefined
    do {
      const next: { readonly items: ReadonlyArray<A>; readonly nextPageToken: string | null } = yield* page(token)
      items.push(...next.items)
      token = next.nextPageToken ?? undefined
    } while (token !== undefined)
    return items
  })
