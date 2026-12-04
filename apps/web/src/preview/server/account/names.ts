// The mock API's names under bchip.eth, as the server answers without Namespace: a handle checked against the rules
// and the world's taken handles, suggestions from your display name, and your name claimed, changed (once every 30
// days) or released, the name you leave free for anyone to claim again; names resolved for sending, and the names
// Base shows for addresses.
import { checkHandle } from "@bluechip/chain/ens/Handle"
import { BluechipApi } from "@bluechip/domain/Api"
import { Forbidden, NotFound } from "@bluechip/domain/Errors"
import type { AgentId, SigningRequestId } from "@bluechip/domain/Ids"
import { agentLabel, AgentNameInfo, agentNameOf } from "@bluechip/domain/names/AgentName"
import { ListingRequest } from "@bluechip/domain/names/Erc8004"
import { suggestHandles } from "@bluechip/domain/names/Handle"
import { HandleCheck, NAME_PARENT, NameRefused, PrimaryNameRequest } from "@bluechip/domain/names/Name"
import { bioProblem, normalizeBio, ProfileRefused, ProfileSettings } from "@bluechip/domain/names/Profile"
import { CopyChange, CopyPreview } from "@bluechip/domain/policies/Copy"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { accountChanged, nextNumber, record } from "../../world/account/changes.ts"
import { findAgent } from "../../world/agents.ts"
import { toAgent } from "../../world/agents/AgentRecord.ts"
import { previewId } from "../../world/ids.ts"
import { accountNameOf, primaryNameOf, recipientOf } from "../../world/names.ts"
import { Preview } from "../Preview.ts"
import { authenticationOptions, expiresSoon } from "./ceremonies.ts"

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

      resolve: Effect.fn(function*({ query }) {
        const recipient = recipientOf(preview.world.names, query.name)
        if (recipient === null) return yield* new NotFound({ resource: "name", id: query.name })
        return recipient
      }),

      lookup: ({ payload }) =>
        Effect.sync(() => ({
          names: Object.fromEntries(
            payload.addresses.slice(0, 50).map((address) => [
              address.toLowerCase(),
              primaryNameOf(preview.world.names, address)
            ])
          )
        })),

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
          // The agents' names move under the new handle with it.
          for (const [agentId, label] of world.names.agentLabels) {
            world.names.agentLabels.set(agentId, `${label.slice(0, label.lastIndexOf("."))}.${handle}`)
          }
          world.names.primary = "notShown"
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
          world.names.agentLabels.clear()
          world.names.primary = "notShown"
          world.names.profile = { public: false, bio: null, allocation: false }
          record(world.account, {
            action: "name.release",
            target: { type: "name", id: current.name },
            summary: `Released ${current.name}`
          })
        })
        preview.emit(accountChanged())
      }),

      agentNames: () =>
        Effect.sync(() => ({
          names: Object.fromEntries(
            [...preview.world.names.agentLabels].map(([agentId, label]) => [agentId, agentNameOf(label)])
          )
        })),

      setAgentName: Effect.fn(function*({ params, payload }) {
        const world = preview.world
        const agent = findAgent(world.agents, params.id)
        if (agent === undefined) return yield* new NotFound({ resource: "agent", id: params.id })
        const mine = world.names.mine
        if (payload.on && mine === null) return yield* new NotFound({ resource: "name", id: "mine" })

        preview.update(({ names }) => {
          if (!payload.on) names.agentLabels.delete(agent.id)
          else if (mine !== null && !names.agentLabels.has(agent.id)) {
            names.agentLabels.set(agent.id, agentLabel(agent.name, mine.handle, new Set(names.agentLabels.values())))
          }
        })
        preview.emit(accountChanged())
        const label = world.names.agentLabels.get(agent.id)
        return new AgentNameInfo({ agentId: agent.id, name: label === undefined ? null : agentNameOf(label) })
      }),

      renameAgent: Effect.fn(function*({ params, payload }) {
        const names = preview.world.names
        const current = names.agentLabels.get(params.id)
        if (current === undefined || names.mine === null) {
          return yield* new NotFound({ resource: "agentName", id: params.id })
        }
        const { handle: label, problem } = checkHandle(payload.label)
        if (problem !== null) return yield* new NameRefused({ reason: problem, nextChangeAt: null })
        const next = `${label}.${names.mine.handle}`
        if (next !== current && [...names.agentLabels.values()].includes(next)) {
          return yield* new NameRefused({ reason: "taken", nextChangeAt: null })
        }
        preview.update((world) => {
          world.names.agentLabels.set(params.id, next)
          if (world.names.mismatched.delete(current)) world.names.mismatched.add(next)
        })
        preview.emit(accountChanged())
        return new AgentNameInfo({ agentId: params.id, name: agentNameOf(next) })
      }),

      setAgentPublic: Effect.fn(function*({ params, payload }) {
        const { names } = preview.world
        if (!names.agentLabels.has(params.id)) return yield* new NotFound({ resource: "agentName", id: params.id })
        preview.update((world) => {
          if (payload.on) world.names.private.delete(params.id)
          else world.names.private.add(params.id)
        })
        preview.emit(accountChanged())
      }),

      prepareListing: Effect.fn(function*({ params }) {
        const world = preview.world
        const label = world.names.agentLabels.get(params.id)
        if (label === undefined) return yield* new NotFound({ resource: "agentName", id: params.id })
        if (world.names.private.has(params.id) || world.names.listed.has(params.id)) return yield* new Forbidden()

        const id = previewId("signing", nextNumber(world.account)) as SigningRequestId
        world.account.signing.set(id, { _tag: "Erc8004Listing", agentId: params.id })
        return new ListingRequest({
          id,
          options: authenticationOptions(world),
          agentName: agentNameOf(label),
          deploysAccount: !world.account.deployed,
          expiresAt: expiresSoon()
        })
      }),

      // The listing lands at once here: the next id in the registry.
      confirmListing: Effect.fn(function*({ params }) {
        const signing = preview.world.account.signing.get(params.id)
        if (signing?._tag !== "Erc8004Listing") return yield* new NotFound({ resource: "listing", id: params.id })

        preview.update((world) => {
          world.account.signing.delete(params.id)
          world.account.deployed = true
          world.names.listed.set(signing.agentId, String(2_000 + world.names.listed.size))
        })
        preview.emit(accountChanged())
      }),

      // The first public agent copies as it is; the second as if its 0x weren't offered here; anything else isn't
      // public, isn't verified or isn't there.
      copyPreview: Effect.fn(function*({ payload }) {
        const { names, agents } = preview.world
        const label = payload.name.trim().toLowerCase().replace(/\.bchip\.eth$/, "")
        const named = [...names.agentLabels].filter(([agentId, each]) =>
          !names.private.has(agentId) && !names.mismatched.has(each)
        )
        const index = named.findIndex(([, each]) => each === label)
        const record = index < 0 ? undefined : findAgent(agents, named[index]![0] as AgentId)
        if (record === undefined || names.mine === null) {
          return yield* new NotFound({ resource: "agent", id: payload.name })
        }

        const agent = toAgent(record)
        return new CopyPreview({
          from: agentNameOf(label),
          accountName: `${names.mine.handle}.${NAME_PARENT}`,
          agentName: agent.name,
          template: record.template,
          spec: agent.spec,
          verified: true,
          changes: index === 1 ? [new CopyChange({ policy: "venues", why: "venueNotOffered" })] : []
        })
      }),

      primary: () => Effect.sync(() => ({ status: preview.world.names.primary })),

      preparePrimary: Effect.fn(function*() {
        const world = preview.world
        const current = world.names.mine
        if (current === null) return yield* new NotFound({ resource: "name", id: "mine" })

        const id = previewId("signing", nextNumber(world.account)) as SigningRequestId
        world.account.signing.set(id, { _tag: "PrimaryName", name: current.name })
        return new PrimaryNameRequest({
          id,
          options: authenticationOptions(world),
          name: current.name,
          deploysAccount: !world.account.deployed,
          expiresAt: expiresSoon()
        })
      }),

      confirmPrimary: Effect.fn(function*({ params }) {
        const signing = preview.world.account.signing.get(params.id)
        if (signing?._tag !== "PrimaryName") return yield* new NotFound({ resource: "primaryName", id: params.id })

        preview.update((world) => {
          world.account.signing.delete(params.id)
          world.account.deployed = true
          world.names.primary = "shown"
          record(world.account, {
            action: "name.primary",
            target: { type: "name", id: signing.name },
            summary: `Showed ${signing.name} on Base`
          })
        })
        preview.emit(accountChanged())
      }),

      profile: () => Effect.sync(() => new ProfileSettings(preview.world.names.profile)),

      setProfile: Effect.fn(function*({ payload }) {
        const bio = normalizeBio(payload.bio)
        const problem = bio === null ? null : bioProblem(bio)
        if (problem !== null) return yield* new ProfileRefused({ reason: problem })
        const mine = preview.world.names.mine
        if (mine === null) return yield* new ProfileRefused({ reason: "noName" })

        const next = { public: payload.public, bio, allocation: payload.allocation }
        preview.update((world) => {
          const before = world.names.profile
          world.names.profile = next
          record(world.account, {
            action: "name.profile",
            target: { type: "name", id: mine.name },
            summary: before.public === next.public ?
              "Changed the public profile" :
              next.public ?
              "Made the public profile public" :
              "Hid the public profile"
          })
        })
        preview.emit(accountChanged())
        return new ProfileSettings(next)
      })
    })
  })
)
