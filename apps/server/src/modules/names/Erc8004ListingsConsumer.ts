// Every agent bluechip lists on ERC-8004 is kept in `erc8004_listings`, from its `AgentListed` event: the group starts
// from the log's beginning, so listings made before the table are there too. Its domain verification file reads them.
import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import * as Effect from "effect/Effect"
import type { Consumer } from "../../platform/eventlog/EventConsumers.ts"
import { EventConsumers } from "../../platform/eventlog/EventConsumers.ts"
import { erc8004Listings } from "./tables.ts"

/** Records each listing once (a replayed event changes nothing). */
export const erc8004ListingsConsumer: Consumer<ChainDeployment> = {
  group: "erc8004-listings",
  types: ["AgentListed"],
  handle: Effect.fnUntraced(function*(envelope, tx) {
    if (envelope.event._tag !== "AgentListed") return
    const deployment = yield* ChainDeployment
    const registry = deployment.erc8004?.identityRegistry
    if (registry === undefined) return

    yield* tx.insert(erc8004Listings).values({
      chainId: deployment.chainId,
      registry,
      tokenId: envelope.event.erc8004Id,
      agentId: envelope.event.agentId as `agent_${string}`,
      listedAt: envelope.at
    }).onConflictDoNothing()
  })
}

/** The consumer, for the scope of the layer. */
export const Erc8004ListingsLive = EventConsumers.consume(erc8004ListingsConsumer)
