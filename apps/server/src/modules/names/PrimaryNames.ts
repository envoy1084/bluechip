// The account's primary name on Base (ENSIP-19): one owner operation, signed with the passkey and sponsored, calls
// `setName` on ENS's `L2ReverseRegistrar` from the account. ENS shows it only while the name's Base address is the
// account, so a released or changed name stops showing by itself and nothing ever clears it. Whether it shows is read
// from ENS as wallets read it (reverse resolution with Base's coin type, after ENS's forward check), never stored.
// It's offered where names carry the account's address on the deployment's chain: production; paper waits for
// Namespace to take Base Sepolia.
import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import { primaryNameCall } from "@bluechip/chain/ens/PrimaryName"
import { type Conflict, Forbidden, NotFound, type SignatureRejected, type Unavailable } from "@bluechip/domain/Errors"
import type { Address, SigningRequestId, UserId } from "@bluechip/domain/Ids"
import { PrimaryNameRequest, PrimaryNameStatus } from "@bluechip/domain/names/Name"
import type { AuthenticationCredential } from "@bluechip/domain/WebAuthn"
import * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Redis from "effect/persistence/Redis"
import * as Schema from "effect/Schema"
import { createPublicClient, type Hex, http, toCoinType } from "viem"
import { mainnet, sepolia } from "viem/chains"
import { Database } from "../../platform/db/Database.ts"
import { EventLog } from "../../platform/eventlog/EventLog.ts"
import { VALKEY_PREFIX } from "../../platform/valkey/Valkey.ts"
import { Analytics } from "../analytics/Analytics.ts"
import { AuditLog } from "../audit/AuditLog.ts"
import { OwnerOperations, type OwnerPasskey } from "../signing/OwnerOperations.ts"
import { type Owner, type SigningRequestRow, SigningRequests } from "../signing/SigningRequests.ts"
import { COINS, NameRegistry } from "./NameRegistry.ts"
import { Names } from "./Names.ts"

const CACHE_SECONDS = 60

/** Showing the account's name on Base. */
export class PrimaryNames extends Context.Service<PrimaryNames, {
  /** Whether the account shows as its current name on Base. */
  readonly status: (owner: Owner) => Effect.Effect<PrimaryNameStatus>
  /** Prepares the operation setting the account's current name as its primary name, for the passkey to sign. */
  readonly prepare: (
    owner: Owner,
    requestId: string
  ) => Effect.Effect<PrimaryNameRequest, NotFound | Forbidden | Conflict | Unavailable>
  /** Checks the passkey's signature and sends it; the name shows once it lands. */
  readonly confirm: (
    owner: Owner,
    id: SigningRequestId,
    credential: typeof AuthenticationCredential.Type
  ) => Effect.Effect<void, NotFound | SignatureRejected | Unavailable>
}>()("@bluechip/server/PrimaryNames") {
  static readonly layer = Layer.effect(
    PrimaryNames,
    Effect.gen(function*() {
      const deployment = yield* ChainDeployment
      const registry = yield* NameRegistry
      const names = yield* Names
      const signing = yield* SigningRequests
      const operations = yield* OwnerOperations
      const db = yield* Database
      const audit = yield* AuditLog
      const events = yield* EventLog
      const analytics = yield* Analytics
      const redis = yield* Redis.Redis
      const scope = yield* Effect.scope

      const registrar = deployment.reverseRegistrar
      const offered = registrar !== null && COINS[registry.network].includes(deployment.chainId)
      const ensRpc = yield* Config.option(Config.String("ENS_RPC_URL"))
      const ens = Option.map(
        ensRpc,
        (url) => createPublicClient({ chain: registry.network === "mainnet" ? mainnet : sepolia, transport: http(url) })
      )

      const cacheKey = (userId: UserId) => `${VALKEY_PREFIX}primary-name:${userId}`
      const forget = (userId: UserId) => redis.send("DEL", cacheKey(userId)).pipe(Effect.ignore)

      const status = Effect.fn("PrimaryNames.status")(function*(owner: Owner) {
        if (!offered) return "notOffered" as const
        const cached = yield* redis.send<string | null>("GET", cacheKey(owner.id)).pipe(
          Effect.flatMap((value) =>
            value === null ? Effect.succeedNone : Schema.decodeUnknownEffect(PrimaryNameStatus)(value).pipe(
              Effect.map(Option.some)
            )
          ),
          Effect.orElseSucceed(() => Option.none<PrimaryNameStatus>())
        )
        if (Option.isSome(cached)) return cached.value

        const current = yield* names.mine(owner.id).pipe(Effect.option)
        if (Option.isNone(current) || Option.isNone(ens)) return "unknown" as const
        if (current.value === null) return "notShown" as const

        const shown = yield* Effect.tryPromise(() =>
          ens.value.getEnsName({ address: owner.account as Hex, coinType: toCoinType(deployment.chainId) })
        ).pipe(Effect.option)
        if (Option.isNone(shown)) return "unknown" as const
        const answer: PrimaryNameStatus = shown.value === current.value.name ? "shown" : "notShown"
        yield* redis.send("SET", cacheKey(owner.id), answer, "EX", String(CACHE_SECONDS)).pipe(Effect.ignore)
        return answer
      })

      const toRequest = Effect.fnUntraced(function*(row: SigningRequestRow) {
        return new PrimaryNameRequest({
          id: row.id as SigningRequestId,
          options: yield* signing.webAuthnOptions(row),
          name: row.payload["name"]!,
          deploysAccount: row.deploysAccount,
          expiresAt: row.expiresAt
        })
      })

      const prepare = Effect.fn("PrimaryNames.prepare")(function*(owner: Owner, requestId: string) {
        if (registrar === null || !offered) return yield* new Forbidden()
        const current = yield* names.mine(owner.id)
        if (current === null) return yield* new NotFound({ resource: "name", id: owner.id })

        const existing = yield* signing.findPrepared(owner, requestId, (payload) => payload["name"] === current.name)
        if (Option.isSome(existing)) return yield* toRequest(existing.value)

        const row = yield* signing.create(owner, {
          requestId,
          kind: "primaryName",
          payload: { name: current.name },
          calls: [primaryNameCall(registrar, current.name)]
        })
        return yield* toRequest(row)
      })

      // Follows the operation to its receipt; once it landed, records it and forgets the cached status.
      const follow = Effect.fnUntraced(function*(owner: Owner, passkey: OwnerPasskey, name: string, userOpHash: Hex) {
        const receipt = yield* operations.wait(passkey, userOpHash).pipe(Effect.option)
        yield* forget(owner.id)
        if (Option.isNone(receipt) || !receipt.value.success) {
          return yield* Effect.logWarning("A primary name's operation didn't land").pipe(
            Effect.annotateLogs({ "user_op.hash": userOpHash })
          )
        }

        yield* db.transaction((tx) =>
          Effect.gen(function*() {
            yield* audit.record(tx, {
              userId: owner.id,
              actor: "user",
              via: "web",
              action: "name.primary",
              target: { type: "name", id: name },
              outcome: "allowed",
              summary: `Showed ${name} on Base`
            })
            yield* events.append(tx, { _tag: "PrimaryNameSet", name, userOpHash }, {
              userId: owner.id,
              account: owner.account as Address
            })
          })
        ).pipe(Effect.orDie)
        yield* events.wake
        yield* analytics.capture(owner.id, { _tag: "name_on_base" }, { id: userOpHash, at: yield* DateTime.now })
      })

      const confirm = Effect.fn("PrimaryNames.confirm")(function*(
        owner: Owner,
        id: SigningRequestId,
        credential: typeof AuthenticationCredential.Type
      ) {
        const { passkey, request } = yield* signing.claim(owner, id, "primaryName", credential)
        const userOpHash = yield* operations.send(passkey, request.userOperation, credential, {
          userId: owner.id,
          kind: "owner",
          priority: "yours"
        })
        yield* follow(owner, passkey, request.payload["name"]!, userOpHash).pipe(Effect.forkIn(scope))
      })

      return PrimaryNames.of({ status, prepare, confirm })
    })
  )
}
