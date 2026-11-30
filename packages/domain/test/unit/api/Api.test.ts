import { BluechipApi } from "@bluechip/domain/Api"
import { assert, describe, it } from "@effect/vitest"
import * as OpenApi from "effect/http-api/OpenApi"

describe("BluechipApi", () => {
  const spec = OpenApi.fromApi(BluechipApi)

  it.each([
    "/api/plan",
    "/api/gas",
    "/api/exports",
    "/api/exports/{id}",
    "/api/trades/route",
    "/api/intents/{id}/route",
    "/api/audit/security",
    "/api/admin/users/{id}/usage",
    "/api/admin/users/{id}/overrides",
    "/api/admin/switches/{name}"
  ])("serves %s", (path) => {
    assert.isDefined(spec.paths[path])
  })

  it("names every operation once", () => {
    const ids = Object.values(spec.paths).flatMap((item) =>
      Object.values(item as Record<string, { readonly operationId?: string }>).flatMap((operation) =>
        operation.operationId === undefined ? [] : [operation.operationId]
      )
    )

    assert.strictEqual(new Set(ids).size, ids.length)
  })
})
