import { BluechipApi } from "@bluechip/domain/Api"
import { CurrentUser } from "@bluechip/domain/Auth"
import { ProfileSettings } from "@bluechip/domain/names/Profile"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { AccountProfiles } from "./AccountProfiles.ts"
import { AgentNames } from "./AgentNames.ts"
import { EnsNames } from "./EnsNames.ts"
import { Erc8004Listings } from "./Erc8004Listings.ts"
import { Names } from "./Names.ts"
import { PrimaryNames } from "./PrimaryNames.ts"

// Your name under bchip.eth: check a handle, suggestions, yours, claim or change it, release it, and show it on Base.
export const NamesHandlers = HttpApiBuilder.group(
  BluechipApi,
  "names",
  Effect.fn(function*(handlers) {
    const names = yield* Names
    const primaryNames = yield* PrimaryNames
    const ens = yield* EnsNames
    const agentNames = yield* AgentNames
    const listings = yield* Erc8004Listings
    const profiles = yield* AccountProfiles

    return handlers.handleAll({
      check: ({ query }) => names.check(query.handle),
      suggest: () => CurrentUser.use((user) => names.suggest(user.id).pipe(Effect.map((handles) => ({ handles })))),
      mine: () => CurrentUser.use((user) => names.mine(user.id)),
      claim: ({ payload }) => CurrentUser.use((user) => names.claim(user.id, payload.handle)),
      release: () => CurrentUser.use((user) => names.release(user.id)),
      resolve: ({ query }) => ens.resolve(query.name),
      lookup: ({ payload }) => ens.namesOf(payload.addresses).pipe(Effect.map((names) => ({ names }))),
      agentNames: () => CurrentUser.use((user) => agentNames.namesOf(user.id).pipe(Effect.map((names) => ({ names })))),
      setAgentName: ({ params, payload }) =>
        CurrentUser.use((user) => agentNames.setOn(user.id, params.id, payload.on)),
      renameAgent: ({ params, payload }) =>
        CurrentUser.use((user) => agentNames.rename(user.id, params.id, payload.label)),
      setAgentPublic: ({ params, payload }) =>
        CurrentUser.use((user) => agentNames.setPublic(user.id, params.id, payload.on)),
      prepareListing: ({ params, payload }) =>
        CurrentUser.use((user) => listings.prepare(user, params.id, payload.requestId)),
      confirmListing: ({ params, payload }) =>
        CurrentUser.use((user) => listings.confirm(user, params.id, payload.credential)),
      copyPreview: ({ payload }) => agentNames.copyPreview(payload.name),
      primary: () => CurrentUser.use((user) => primaryNames.status(user).pipe(Effect.map((status) => ({ status })))),
      preparePrimary: ({ payload }) => CurrentUser.use((user) => primaryNames.prepare(user, payload.requestId)),
      confirmPrimary: ({ params, payload }) =>
        CurrentUser.use((user) => primaryNames.confirm(user, params.id, payload.credential)),
      profile: () => CurrentUser.use((user) => profiles.settings(user.id)),
      setProfile: ({ payload }) => CurrentUser.use((user) => profiles.set(user.id, new ProfileSettings(payload)))
    })
  })
)

// What anyone may read without signing in: an account's and an agent's public profiles.
export const PublicHandlers = HttpApiBuilder.group(
  BluechipApi,
  "public",
  Effect.fn(function*(handlers) {
    const agentNames = yield* AgentNames
    const listings = yield* Erc8004Listings
    const profiles = yield* AccountProfiles

    return handlers.handleAll({
      accountProfile: ({ params }) => profiles.profile(params.handle),
      agentProfile: ({ params }) => agentNames.profile(params.label),
      agentSpec: ({ params }) => agentNames.spec(params.label),
      erc8004Registration: ({ params }) => listings.registrationFile(params.seed)
    })
  })
)
