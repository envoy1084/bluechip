// The mock API's public group: an agent's profile by its label, as anyone sees it without signing in, checked against
// the made-up chain (one of heavy's agents disagrees with it, so its rules aren't served), and a public agent's rules.
// Its art is drawn here as data URLs, since the preview serves no images.
import { BluechipApi } from "@bluechip/domain/Api"
import { agentArtSeed, avatarSvg, headerSvg } from "@bluechip/domain/art/Art"
import { NotFound } from "@bluechip/domain/Errors"
import type { AgentId } from "@bluechip/domain/Ids"
import { agentNameOf, AgentProfile } from "@bluechip/domain/names/AgentName"
import { NAME_PARENT } from "@bluechip/domain/names/Name"
import { describeSpec } from "@bluechip/domain/policies/Catalog"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { network } from "../../../lib/network.ts"
import { findAgent } from "../../world/agents.ts"
import { toAgent } from "../../world/agents/AgentRecord.ts"
import { stockName } from "../../world/agents/stockName.ts"
import { ACCOUNT_ADDRESS } from "../../world/cast.ts"
import { Preview } from "../Preview.ts"

/** A made-up hex value of `bytes` bytes, the same for the same text. */
const hexOf = (text: string, bytes: number): string => {
  let hex = ""
  for (let index = 0; hex.length < bytes * 2; index++) {
    hex += ((text.charCodeAt(index % text.length) + 17) * 2_654_435_761 * (index + 5)).toString(16).slice(-4)
  }
  return `0x${hex.slice(0, bytes * 2)}`
}

const dataUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`

export const PublicHandlers = HttpApiBuilder.group(
  BluechipApi,
  "public",
  Effect.fn(function*(handlers) {
    const preview = yield* Preview

    return handlers.handleAll({
      agentProfile: Effect.fn(function*({ params }) {
        const { names, agents } = preview.world
        const agentId = [...names.agentLabels].find(([, label]) => label === params.label)?.[0]
        const record = agentId === undefined ? undefined : findAgent(agents, agentId as AgentId)
        if (record === undefined || names.mine === null) {
          return yield* new NotFound({ resource: "agent", id: params.label })
        }

        const agent = toAgent(record)
        const isPublic = !names.private.has(record.id)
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
          chainId: network === "sepolia" ? 84532 : 8453,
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
          public: isPublic,
          can: isPublic ? rules.can : [],
          never: isPublic ? rules.never : [],
          specVerified: isPublic && !mismatch
        })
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
