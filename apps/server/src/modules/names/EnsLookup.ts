// Reading ENS: the addresses a name lists for sending on Base (Base's coin type, ENSIP-19's default, Ethereum's), and
// an address's primary name on Base. With `ENS_RPC_URL`, ENS itself through viem and its universal resolver (which
// follows CCIP-Read to Namespace's gateway), on `ENS_NETWORK`: production's Ethereum, paper's Sepolia. Without it
// (development and tests), the names bluechip holds in its own registry, so a name claimed locally can be paid.
import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import { Unavailable } from "@bluechip/domain/Errors"
import { type Address, Address as AddressSchema } from "@bluechip/domain/Ids"
import { NAME_PARENT, NameRecords } from "@bluechip/domain/names/Name"
import { isBluechipName, type ListedAddresses } from "@bluechip/domain/names/Recipient"
import * as Config from "effect/Config"
import type { ConfigError } from "effect/Config"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import { createPublicClient, getAddress, http, toCoinType } from "viem"
import { mainnet, sepolia } from "viem/chains"
import { NameRegistry } from "./NameRegistry.ts"

// ENSIP-19's default EVM coin type: an address for every EVM chain.
const DEFAULT_EVM_COIN = BigInt(0x80000000)

const unavailable = new Unavailable({ dependency: "names", retryAfterSeconds: null })

const toAddress = (value: string | null | undefined): Address | null =>
  value === null || value === undefined ? null : AddressSchema.make(getAddress(value))

/** ENS, as bluechip reads it for sending and for showing who's who. */
export class EnsLookup extends Context.Service<EnsLookup, {
  /** The addresses `name` (normalised) lists that matter on Base. */
  readonly addresses: (name: string) => Effect.Effect<ListedAddresses, Unavailable>
  /** `address`'s primary name on Base, after ENS's forward check; `null` without one. */
  readonly nameOf: (address: Address) => Effect.Effect<string | null, Unavailable>
}>()("@bluechip/server/EnsLookup") {
  /** ENS through viem on `network`, over `rpcUrl`. */
  static readonly layerRpc = (network: "mainnet" | "sepolia", rpcUrl: string) =>
    Layer.effect(
      EnsLookup,
      Effect.gen(function*() {
        const chainId = (yield* ChainDeployment).chainId
        const client = createPublicClient({ chain: network === "mainnet" ? mainnet : sepolia, transport: http(rpcUrl) })
        const read = <A>(operation: string, run: () => Promise<A>) =>
          Effect.tryPromise(run).pipe(
            Effect.catch((cause) =>
              Effect.logWarning(`ENS couldn't ${operation}`, cause).pipe(Effect.andThen(Effect.fail(unavailable)))
            ),
            Effect.withSpan(`ens.${operation}`)
          )

        return EnsLookup.of({
          addresses: (name) =>
            Effect.all({
              base: read("resolve", () => client.getEnsAddress({ name, coinType: toCoinType(chainId) })),
              anyChain: read("resolve", () => client.getEnsAddress({ name, coinType: DEFAULT_EVM_COIN })),
              ethereum: read("resolve", () => client.getEnsAddress({ name }))
            }, { concurrency: "unbounded" }).pipe(
              Effect.map((found) => ({
                base: toAddress(found.base),
                anyChain: toAddress(found.anyChain),
                ethereum: toAddress(found.ethereum)
              }))
            ),
          nameOf: (address) =>
            read(
              "reverse",
              () => client.getEnsName({ address: address as `0x${string}`, coinType: toCoinType(chainId) })
            ).pipe(
              Effect.map((name) => name ?? null)
            )
        })
      })
    )

  /** The names in bluechip's own registry, and nothing else, for development and tests. */
  static readonly layerRegistry = Layer.effect(
    EnsLookup,
    Effect.gen(function*() {
      const registry = yield* NameRegistry
      return EnsLookup.of({
        addresses: (name) => {
          const none: ListedAddresses = { base: null, anyChain: null, ethereum: null }
          if (!isBluechipName(name)) return Effect.succeed(none)
          return registry.get(name.slice(0, -`.${NAME_PARENT}`.length)).pipe(
            Effect.map(Option.match({
              onNone: () => none,
              onSome: (record) => ({
                base: toAddress(record.addresses["8453"]),
                anyChain: null,
                ethereum: toAddress(record.addresses["60"])
              })
            }))
          )
        },
        nameOf: (address) =>
          registry.ownedBy(address).pipe(
            Effect.map((records) => {
              const account = records.find((record) => record.texts[NameRecords.kind] === "account")
              return account === undefined ? null : `${account.label}.${NAME_PARENT}`
            })
          )
      })
    })
  )

  /** ENS over `ENS_RPC_URL`; without it, bluechip's registry, except on paper and production, which need it. */
  static readonly layer: Layer.Layer<EnsLookup, ConfigError, ChainDeployment | NameRegistry> = Layer.unwrap(
    Effect.gen(function*() {
      const rpcUrl = yield* Config.option(Config.String("ENS_RPC_URL"))
      if (Option.isSome(rpcUrl)) {
        const network = yield* Config.Literals(["mainnet", "sepolia"], "ENS_NETWORK").pipe(
          Config.withDefault("sepolia" as const)
        )
        return EnsLookup.layerRpc(network, rpcUrl.value) as Layer.Layer<
          EnsLookup,
          never,
          ChainDeployment | NameRegistry
        >
      }
      const environment = yield* Config.Literals(["development", "paper", "production"], "DEPLOYMENT_ENVIRONMENT").pipe(
        Config.withDefault("development" as const)
      )
      if (environment !== "development") {
        return yield* Effect.die(new Error("ENS_RPC_URL is required on paper and production"))
      }
      return EnsLookup.layerRegistry as Layer.Layer<EnsLookup, never, ChainDeployment | NameRegistry>
    })
  )
}
