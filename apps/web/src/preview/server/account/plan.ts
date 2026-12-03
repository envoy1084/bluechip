// The mock API's plan, billing (`billing.ts`), gas setting and exports, read from the world's plan slice and counted from its records
// (`world/usage.ts`): the admin console reads and changes the same overrides. An export asked for counts against the
// month's, builds for a few seconds, then is ready to download; a gas setting chosen stays.
import { BluechipApi } from "@bluechip/domain/Api"
import { NotFound } from "@bluechip/domain/Errors"
import { Export } from "@bluechip/domain/exports/Export"
import type { ExportId } from "@bluechip/domain/Ids"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as Layer from "effect/Layer"
import { previewId } from "../../world/ids.ts"
import { exportFileOf, type PlanSlice } from "../../world/plan.ts"
import { gasSettingOf, limitReached, planUsageOf } from "../../world/usage.ts"
import { Preview } from "../Preview.ts"
import { BillingHandlers } from "./billing.ts"

const DAY_MS = 86_400_000

// How long an export takes to build in preview.
const BUILD_MS = 4000

const PlansHandlers = HttpApiBuilder.group(
  BluechipApi,
  "plans",
  Effect.fn(function*(handlers) {
    const preview = yield* Preview
    return handlers.handleAll({ mine: () => Effect.sync(() => planUsageOf(preview.world, Date.now())) })
  })
)

const GasHandlers = HttpApiBuilder.group(
  BluechipApi,
  "gas",
  Effect.fn(function*(handlers) {
    const preview = yield* Preview

    return handlers.handleAll({
      setting: () => Effect.sync(() => gasSettingOf(preview.world, Date.now())),
      change: ({ payload }) =>
        Effect.sync(() => {
          preview.update((world) => {
            world.plan.gasMode = payload.mode
          })
          return gasSettingOf(preview.world, Date.now())
        })
    })
  })
)

// An export being built is ready once its few seconds have passed.
const settled = (plan: PlanSlice, now: number) => {
  plan.exports = plan.exports.map((each) =>
    each.status === "building" && now - DateTime.toEpochMillis(each.createdAt) >= BUILD_MS ?
      new Export({
        ...each,
        status: "ready",
        url: exportFileOf(each.format),
        expiresAt: DateTime.makeUnsafe(now + 7 * DAY_MS)
      }) :
      each
  )
  return plan.exports
}

const ExportsHandlers = HttpApiBuilder.group(
  BluechipApi,
  "exports",
  Effect.fn(function*(handlers) {
    const preview = yield* Preview

    return handlers.handleAll({
      create: ({ payload }) =>
        Effect.gen(function*() {
          const now = Date.now()
          const refused = limitReached(preview.world, "exports", now)
          if (refused !== null) return yield* refused

          const made = new Export({
            id: previewId("export", 100 + preview.world.plan.exports.length) as ExportId,
            kind: payload.kind,
            format: payload.format,
            taxYear: payload.taxYear,
            status: "building",
            url: null,
            expiresAt: null,
            createdAt: DateTime.makeUnsafe(now)
          })
          preview.update((world) => {
            world.plan.exports = [made, ...world.plan.exports]
          })
          return made
        }),
      list: () => Effect.sync(() => settled(preview.world.plan, Date.now())),
      export: ({ params }) =>
        Effect.suspend(() => {
          const found = settled(preview.world.plan, Date.now()).find((each) => each.id === params.id)
          return found === undefined
            ? Effect.fail(new NotFound({ resource: "export", id: params.id }))
            : Effect.succeed(found)
        })
    })
  })
)

export const PlanGroupsLive = Layer.mergeAll(PlansHandlers, GasHandlers, ExportsHandlers, BillingHandlers)
