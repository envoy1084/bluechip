import { BluechipApi } from "@bluechip/domain/Api"
import { CurrentUser } from "@bluechip/domain/Auth"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { AgentJournal } from "../journal/AgentJournal.ts"
import { AgentNames } from "../names/AgentNames.ts"
import { AgentRequests } from "./AgentRequests.ts"
import { Agents } from "./Agents.ts"
import { AgentUpgrades } from "./AgentUpgrades.ts"
import { ForeignSessions } from "./ForeignSessions.ts"

export const AgentsHandlers = HttpApiBuilder.group(
  BluechipApi,
  "agents",
  Effect.fn(function*(handlers) {
    const agents = yield* Agents
    const requests = yield* AgentRequests
    const upgrades = yield* AgentUpgrades
    const journal = yield* AgentJournal
    const foreign = yield* ForeignSessions
    const agentNames = yield* AgentNames

    return handlers.handleAll({
      list: () => CurrentUser.use((user) => agents.list(user)),
      agent: ({ params }) => CurrentUser.use((user) => agents.find(user, params.id)),
      foreignSessions: () => CurrentUser.use((user) => foreign.list(user.id)),
      usage: ({ params }) => CurrentUser.use((user) => agents.usage(user, params.id)),
      journal: ({ params, query }) => CurrentUser.use((user) => journal.page(user, params.id, query)),
      sessions: ({ params }) => CurrentUser.use((user) => agents.sessions(user, params.id)),
      pause: ({ params }) => CurrentUser.use((user) => agents.pause(user, params.id)),
      resume: ({ params }) => CurrentUser.use((user) => agents.resume(user, params.id)),
      pauseAll: () => CurrentUser.use((user) => agents.pauseAll(user)),
      resumeAll: () => CurrentUser.use((user) => agents.resumeAll(user)),
      create: ({ payload }) =>
        CurrentUser.use((user) =>
          Effect.gen(function*() {
            // A chosen name label is checked before anything is made, and kept once the agent is.
            const label = payload.nameLabel === undefined
              ? null
              : yield* agentNames.checkLabel(user.id, payload.nameLabel)
            const request = yield* requests.create(user, payload)
            if (label !== null) yield* agentNames.keepLabel(request.agent.id, label)
            return request
          })
        ),
      lock: ({ params, payload }) => CurrentUser.use((user) => requests.lock(user, params.id, payload.requestId)),
      change: ({ params, payload }) => CurrentUser.use((user) => requests.change(user, params.id, payload)),
      renew: ({ params, payload }) => CurrentUser.use((user) => requests.renew(user, params.id, payload.requestId)),
      remove: ({ params, payload }) => CurrentUser.use((user) => requests.remove(user, params.id, payload.requestId)),
      confirm: ({ params, payload }) =>
        CurrentUser.use((user) => requests.confirm(user, params.id, payload.credential)),
      removeAll: ({ payload }) => CurrentUser.use((user) => requests.removeAll(user, payload.requestId)),
      confirmRemoveAll: ({ params, payload }) =>
        CurrentUser.use((user) => requests.confirmRemoveAll(user, params.id, payload.credential)),
      upgradeAll: ({ payload }) => CurrentUser.use((user) => upgrades.prepare(user, payload.requestId)),
      confirmUpgradeAll: ({ params, payload }) =>
        CurrentUser.use((user) => upgrades.confirm(user, params.id, payload.credential))
    })
  })
)
