// Agents' names follow the event log: an agent's lock, change, renewal, pause and expiry rewrite its records from the
// chain, its removal deletes its name, and the account's name being claimed, changed or released creates, moves or
// deletes its agents' names. Each write is a whole record, so an event handled twice changes nothing; a write that
// fails holds this group's bucket until Namespace answers again.
import type { UserId } from "@bluechip/domain/Ids"
import * as Effect from "effect/Effect"
import type { Consumer } from "../../platform/eventlog/EventConsumers.ts"
import { EventConsumers } from "../../platform/eventlog/EventConsumers.ts"
import { AgentStore } from "../agents/AgentStore.ts"
import { AgentNames } from "./AgentNames.ts"
import { Erc8004Listings } from "./Erc8004Listings.ts"

/** The consumer group that keeps agents' names. */
export const AGENT_NAMES_GROUP = "agent-names"

/** Keeps every agent's name in step with its agent and its account's name. */
export const agentNamesConsumer: Consumer<AgentNames | AgentStore | Erc8004Listings> = {
  group: AGENT_NAMES_GROUP,
  types: [
    "AgentLocked",
    "AgentChanged",
    "AgentRenewed",
    "AgentPaused",
    "AgentResumed",
    "AgentExpired",
    "AgentRevoked",
    "NameClaimed",
    "NameChanged",
    "NameReleased"
  ],
  handle: Effect.fnUntraced(function*(envelope) {
    if (envelope.userId === null) return
    const userId = envelope.userId as UserId
    const names = yield* AgentNames
    const event = envelope.event

    switch (event._tag) {
      case "AgentLocked": {
        yield* names.sync(event.agentId, { create: true })
        // A lock may have listed the agent on ERC-8004 in the same operation: recorded once its name exists.
        return yield* (yield* Erc8004Listings).afterLock(event.agentId)
      }
      case "AgentChanged":
      case "AgentRenewed":
      case "AgentPaused":
      case "AgentResumed":
      case "AgentExpired":
        return yield* names.sync(event.agentId, { create: false })
      case "AgentRevoked":
        return yield* names.remove(userId, event.agentId)
      case "NameClaimed": {
        const store = yield* AgentStore
        const owner = { id: userId, account: (envelope.account ?? "0x") as never }
        const agents = [...yield* store.running(owner, false), ...yield* store.running(owner, true)]
        for (const agent of agents) yield* names.sync(agent.id, { create: true })
        return
      }
      case "NameChanged":
        return yield* names.rehome(userId, event.to.slice(0, event.to.indexOf(".")))
      case "NameReleased":
        return yield* names.rehome(userId, null)
    }
  })
}

/** The consumer, for the scope of the layer. */
export const AgentNamesLive = EventConsumers.consume(agentNamesConsumer)
