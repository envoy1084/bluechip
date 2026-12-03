/**
 * The network's catalog on a local chain: published in `Catalogs` as `packages/chain` builds it from the deployment,
 * so agents locked on the devnet or a fork point at the same address they would on Base.
 *
 * @since 0.0.0
 */
import { currentContracts, type Deployment } from "@bluechip/chain/Deployment"
import { catalogInit, catalogOf, encodeCatalogInit } from "@bluechip/chain/policies/CatalogConfig"
import { catalogsAbi } from "@bluechip/chain/policies/Deployed"
import * as Effect from "effect/Effect"
import { type Address, encodeFunctionData } from "viem"
import type { Anvil } from "./Anvil.ts"
import { DevnetError } from "./DevnetError.ts"

/**
 * Publishes `deployment`'s catalog on the chain at `node`, from Anvil's first unlocked account, unless it already is;
 * fails when it isn't published after. `Catalogs`, the venue adapters, the tokens, the feeds and the pools must be
 * there first: publishing reads their decimals and checks the venues' settings.
 *
 * @stability unstable
 * @category catalogs
 * @since 0.0.0
 */
export const publishCatalog = Effect.fnUntraced(function*(node: Anvil["Service"], deployment: Deployment) {
  const catalog = catalogOf(deployment)
  const isPublished = node.use("Catalogs.isCatalog", (client) =>
    client.readContract({
      address: currentContracts(deployment).catalogs,
      abi: catalogsAbi,
      functionName: "isCatalog",
      args: [catalog]
    }))

  if (yield* isPublished) return { catalog, status: "present" as const }
  yield* node.send("publishing the catalog", {
    to: currentContracts(deployment).catalogs,
    data: encodeFunctionData({
      abi: catalogsAbi,
      functionName: "publish",
      args: [encodeCatalogInit(catalogInit(deployment))]
    })
  })
  if (!(yield* isPublished)) {
    return yield* new DevnetError({ operation: "publishing the catalog", cause: `nothing published at ${catalog}` })
  }
  return { catalog: catalog as Address, status: "published" as const }
})
