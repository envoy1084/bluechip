// The mock API's public group: an agent's profile by its label, as anyone sees it without signing in, checked against
// the made-up chain (one of heavy's agents disagrees with it, so its rules aren't served), and a public agent's rules.
// Its art is drawn here as data URLs, since the preview serves no images. The first named agent is listed on
// ERC-8004, with some feedback in typical, and its registration file is served by its art seed.
import { BluechipApi } from "@bluechip/domain/Api"
import { accountArtSeed, agentArtSeed, avatarSvg, headerSvg } from "@bluechip/domain/art/Art"
import { NotFound } from "@bluechip/domain/Errors"
import type { AgentId } from "@bluechip/domain/Ids"
import { agentNameOf, AgentProfile } from "@bluechip/domain/names/AgentName"
import { Erc8004Listing, REGISTRATION_TYPE, registrationUriOf, Reputation } from "@bluechip/domain/names/Erc8004"
import { NAME_PARENT } from "@bluechip/domain/names/Name"
import { AccountProfile, allocationOf, ProfileAgent } from "@bluechip/domain/names/Profile"
import { describeSpec } from "@bluechip/domain/policies/Catalog"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { apiOrigin } from "../../../lib/api/origin.ts"
import { network } from "../../../lib/network.ts"
import { accountAgeDays } from "../../world/account/security.ts"
import { findAgent } from "../../world/agents.ts"
import { toAgent } from "../../world/agents/AgentRecord.ts"
import { stockName } from "../../world/agents/stockName.ts"
import { ACCOUNT_ADDRESS } from "../../world/cast.ts"
import { portfolioOf } from "../../world/market/valuation.ts"
import { ERC8004_REGISTRY } from "../../world/names.ts"
import { Preview } from "../Preview.ts"

/** A made-up hex value of `bytes` bytes, the same for the same text. */
const hexOf = (text: string, bytes: number): string => {
  let hex = ""
  for (let index = 0; hex.length < bytes * 2; index++) {
    hex += ((text.charCodeAt(index % text.length) + 17) * 2_654_435_761 * (index + 5)).toString(16).slice(-4)
  }
  return `0x${hex.slice(0, bytes * 2)}`
}

const chainId = network === "sepolia" ? 84532 : 8453

const dataUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`

export const PublicHandlers = HttpApiBuilder.group(
  BluechipApi,
  "public",
  Effect.fn(function*(handlers) {
    const preview = yield* Preview

    return handlers.handleAll({
      // Yours, while it's public: what the account holds from the market's portfolio, and its public agents.
      accountProfile: Effect.fn(function*({ params }) {
        const { names, agents, market, cast } = preview.world
        if (names.mine === null || names.mine.handle !== params.handle.toLowerCase() || !names.profile.public) {
          return yield* new NotFound({ resource: "profile", id: params.handle })
        }
        const seed = accountArtSeed(ACCOUNT_ADDRESS)
        const publicAgents = [...names.agentLabels].flatMap(([agentId, label]) => {
          const record = names.private.has(agentId) ? undefined : findAgent(agents, agentId as AgentId)
          if (record === undefined) return []
          const agent = toAgent(record)
          const expired = agent.lockedUntil !== null && DateTime.isLessThan(agent.lockedUntil, DateTime.nowUnsafe())
          return [
            new ProfileAgent({
              name: agent.name,
              label,
              avatar: dataUrl(avatarSvg(agentArtSeed(ACCOUNT_ADDRESS, record.lane))),
              status: expired ? "expired" : agent.paused ? "paused" : "active",
              verified: !names.mismatched.has(label),
              listed: names.listed.has(agentId)
            })
          ]
        })
        return new AccountProfile({
          name: names.mine.name,
          handle: names.mine.handle,
          account: ACCOUNT_ADDRESS,
          avatar: dataUrl(avatarSvg(seed)),
          header: dataUrl(headerSvg(seed)),
          bio: names.profile.bio,
          since: DateTime.subtract(DateTime.nowUnsafe(), { days: accountAgeDays(cast) }),
          allocation: names.profile.allocation ? allocationOf(portfolioOf(market, Date.now())) : null,
          agents: publicAgents
        })
      }),

      agentProfile: Effect.fn(function*({ params }) {
        const { names, agents } = preview.world
        const agentId = [...names.agentLabels].find(([, label]) => label === params.label)?.[0]
        const record = agentId === undefined ? undefined : findAgent(agents, agentId as AgentId)
        if (record === undefined || names.mine === null) {
          return yield* new NotFound({ resource: "agent", id: params.label })
        }

        const agent = toAgent(record)
        const isPublic = !names.private.has(record.id)
        const listedId = names.listed.get(record.id)
        const rules = describeSpec(agent.spec, stockName)
        const seed = agentArtSeed(ACCOUNT_ADDRESS, record.lane)
        const config = hexOf(`config-${record.id}`, 20)
        const terms = hexOf(`terms-${record.id}`, 32)
        const mismatch = names.mismatched.has(params.label)
        const expired = agent.lockedUntil !== null && DateTime.isLessThan(agent.lockedUntil, DateTime.nowUnsafe())
        return new AgentProfile({
          name: agentNameOf(params.label),
          label: params.label,
          accountName: `${names.mine.handle}.${NAME_PARENT}`,
          account: ACCOUNT_ADDRESS,
          sessionKey: hexOf(`key-${record.id}`, 20),
          chainId,
          status: expired ? "expired" : agent.paused ? "paused" : "active",
          lockedUntil: agent.lockedUntil === null ? null : DateTime.formatIso(agent.lockedUntil),
          rules: "v0",
          guard: hexOf("guard", 20),
          config,
          terms,
          permission: hexOf(`permission-${record.id}`, 32),
          avatar: dataUrl(avatarSvg(seed)),
          header: dataUrl(headerSvg(seed)),
          check: mismatch ? { status: "mismatch", mismatch: "terms" } : { status: "verified", mismatch: null },
          accountProfile: names.profile.public,
          public: isPublic,
          can: isPublic ? rules.can : [],
          never: isPublic ? rules.never : [],
          specVerified: isPublic && !mismatch,
          erc8004: listedId === undefined ?
            null :
            new Erc8004Listing({
              agentId: listedId,
              registry: `eip155:${chainId}:${ERC8004_REGISTRY}`,
              active: isPublic && !expired && !agent.paused,
              ensip25: true,
              registrationUri: registrationUriOf(apiOrigin, seed)
            }),
          reputation: listedId === undefined ?
            null :
            new Reputation(listedId === "42" ? { count: 7, average: 4.6 } : { count: 0, average: null })
        })
      }),

      erc8004Registration: Effect.fn(function*({ params }) {
        const { names, agents } = preview.world
        const record = agents.agents.find((each) => agentArtSeed(ACCOUNT_ADDRESS, each.lane) === params.seed)
        const listedId = record === undefined ? undefined : names.listed.get(record.id)
        const label = record === undefined ? undefined : names.agentLabels.get(record.id)
        if (record === undefined || listedId === undefined || label === undefined) {
          return yield* new NotFound({ resource: "registration", id: params.seed })
        }

        const name = agentNameOf(label)
        return {
          type: REGISTRATION_TYPE,
          name,
          description: "An agent on bluechip, trading within rules Base enforces.",
          image: dataUrl(avatarSvg(params.seed)),
          services: [{ name: "ENS", endpoint: name }],
          active: !names.private.has(record.id),
          registrations: [{ agentId: Number(listedId), agentRegistry: `eip155:${chainId}:${ERC8004_REGISTRY}` }],
          supportedTrust: ["reputation"],
          bluechip: {
            account: ACCOUNT_ADDRESS,
            sessionKey: hexOf(`key-${record.id}`, 20),
            terms: hexOf(`terms-${record.id}`, 32),
            guard: hexOf("guard", 20),
            rules: "v0"
          }
        }
      }),

      agentSpec: Effect.fn(function*({ params }) {
        const { names, agents } = preview.world
        const agentId = [...names.agentLabels].find(([, label]) => label === params.label)?.[0]
        const record = agentId === undefined ? undefined : findAgent(agents, agentId as AgentId)
        if (record === undefined || names.private.has(record.id) || names.mismatched.has(params.label)) {
          return yield* new NotFound({ resource: "agentSpec", id: params.label })
        }
        return { spec: toAgent(record).spec, template: record.template }
      })
    })
  })
)
