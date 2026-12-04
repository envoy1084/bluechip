// The mock API's names under bchip.eth, as the server answers without Namespace: a handle checked against the rules
// and the world's taken handles, suggestions from your display name, and your name claimed, changed (once every 30
// days) or released, the name you leave free for anyone to claim again.
import { checkHandle } from "@bluechip/chain/ens/Handle"
import { BluechipApi } from "@bluechip/domain/Api"
import { NotFound } from "@bluechip/domain/Errors"
import { suggestHandles } from "@bluechip/domain/names/Handle"
import { HandleCheck, NameRefused } from "@bluechip/domain/names/Name"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { accountChanged, record } from "../../world/account/changes.ts"
import { accountNameOf } from "../../world/names.ts"
import { Preview } from "../Preview.ts"

const SUGGESTIONS = 3

export const NamesHandlers = HttpApiBuilder.group(
  BluechipApi,
  "names",
  Effect.fn(function*(handlers) {
    const preview = yield* Preview

    return handlers.handleAll({
      check: ({ query }) =>
        Effect.sync(() => {
          const { handle, problem } = checkHandle(query.handle)
          const status = problem ?? (preview.world.names.taken.has(handle) ? "taken" : "available")
          return new HandleCheck({ handle, status })
        }),

      suggest: () =>
        Effect.sync(() => ({
          handles: suggestHandles(preview.world.account.user.displayName, SUGGESTIONS * 3)
            .filter((handle) => !preview.world.names.taken.has(handle))
            .slice(0, SUGGESTIONS)
        })),

      mine: () => Effect.sync(() => preview.world.names.mine),

      claim: Effect.fn(function*({ payload }) {
        const { handle, problem } = checkHandle(payload.handle)
        if (problem !== null) return yield* new NameRefused({ reason: problem, nextChangeAt: null })

        const now = DateTime.nowUnsafe()
        const current = preview.world.names.mine
        if (current?.handle === handle) return current
        if (preview.world.names.taken.has(handle)) {
          return yield* new NameRefused({ reason: "taken", nextChangeAt: null })
        }
        const waitUntil = current === null ? null : accountNameOf(current.handle, current.changedAt, now).nextChangeAt
        if (waitUntil !== null) return yield* new NameRefused({ reason: "tooSoon", nextChangeAt: waitUntil })

        const claimed = accountNameOf(handle, now, now)
        preview.update((world) => {
          if (current !== null) world.names.taken.delete(current.handle)
          world.names.taken.add(handle)
          world.names.mine = claimed
          record(world.account, {
            action: current === null ? "name.claim" : "name.change",
            target: { type: "name", id: claimed.name },
            summary: current === null ? `Claimed ${claimed.name}` : `Changed ${current.name} to ${claimed.name}`
          })
        })
        preview.emit(accountChanged())
        return claimed
      }),

      release: Effect.fn(function*() {
        const current = preview.world.names.mine
        if (current === null) return yield* new NotFound({ resource: "name", id: "mine" })

        preview.update((world) => {
          world.names.taken.delete(current.handle)
          world.names.mine = null
          record(world.account, {
            action: "name.release",
            target: { type: "name", id: current.name },
            summary: `Released ${current.name}`
          })
        })
        preview.emit(accountChanged())
      })
    })
  })
)
