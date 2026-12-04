// Listing a public agent on ERC-8004's Identity Registry: one owner operation from the account (which then owns the
// agent's token), at a registration URI fixed by the agent's art seed. A listing made with the agent's lock is found
// after the lock from the registry's `Registered` logs for the account; one made later, from its own receipt. Either
// way its id goes on the agent's name (`bluechip.erc8004`) with ENSIP-25's record vouching for it, nothing stored
// here. The registration file is built on request from the name and the chain. A token can't be burnt, so an agent
// made private, removed or expired says it's no longer active.
import { ChainClient } from "@bluechip/chain/ChainClient"
import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import { erc8004Abi, registerCall, registeredIn } from "@bluechip/chain/ens/Erc8004"
import { agentArtSeed, isArtSeed } from "@bluechip/domain/art/Art"
import { type Conflict, Forbidden, NotFound, type SignatureRejected, type Unavailable } from "@bluechip/domain/Errors"
import type { Address, AgentId, SigningRequestId, UserId } from "@bluechip/domain/Ids"
import { agentNameOf, rulesProse } from "@bluechip/domain/names/AgentName"
import {
  listingRef,
  ListingRequest,
  REGISTRATION_TYPE,
  type RegistrationFile,
  registrationUriOf
} from "@bluechip/domain/names/Erc8004"
import { NAME_PARENT } from "@bluechip/domain/names/Name"
import type { AuthenticationCredential } from "@bluechip/domain/WebAuthn"
import { and, eq, sql } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import type { Hex } from "viem"
import { AppConfig } from "../../config/AppConfig.ts"
import { Database } from "../../platform/db/Database.ts"
import { EventLog } from "../../platform/eventlog/EventLog.ts"
import { accounts } from "../accounts/tables.ts"
import { AgentStore } from "../agents/AgentStore.ts"
import { agents } from "../agents/tables.ts"
import { Analytics } from "../analytics/Analytics.ts"
import { AuditLog } from "../audit/AuditLog.ts"
import { OwnerOperations } from "../signing/OwnerOperations.ts"
import { type Owner, type SigningRequestRow, SigningRequests } from "../signing/SigningRequests.ts"
import { AgentNames } from "./AgentNames.ts"
import { erc8004Listings } from "./tables.ts"

// How far back after a lock the registry's logs are searched for a listing it made.
const LOCK_LOOKBACK_BLOCKS = BigInt(2_000)

/** Agents' ERC-8004 listings. */
export class Erc8004Listings extends Context.Service<Erc8004Listings, {
  /** Prepares listing a public, named agent, for the passkey to sign; `Forbidden` where it's not offered or not public. */
  readonly prepare: (
    owner: Owner,
    agentId: AgentId,
    requestId: string
  ) => Effect.Effect<ListingRequest, NotFound | Forbidden | Conflict | Unavailable>
  /** Checks the passkey's signature and sends it; the listing goes on the agent's name once it lands. */
  readonly confirm: (
    owner: Owner,
    id: SigningRequestId,
    credential: typeof AuthenticationCredential.Type
  ) => Effect.Effect<void, NotFound | SignatureRejected | Unavailable>
  /** After an agent's lock: records the listing its lock made, if it made one. */
  readonly afterLock: (agentId: string) => Effect.Effect<void, Unavailable>
  /** A listed agent's registration file, by its art seed. */
  readonly registrationFile: (seed: string) => Effect.Effect<RegistrationFile, NotFound | Unavailable>
  /**
   * Every listing bluechip has made, as ERC-8004's endpoint domain verification lists them
   * (`/.well-known/agent-registration.json`): the agents' web endpoints are all on bluechip's site.
   */
  readonly domainRegistrations: Effect.Effect<
    ReadonlyArray<{ readonly agentId: number; readonly agentRegistry: string }>
  >
}>()("@bluechip/server/Erc8004Listings") {
  static readonly layer = Layer.effect(
    Erc8004Listings,
    Effect.gen(function*() {
      const deployment = yield* ChainDeployment
      const chain = yield* ChainClient
      const config = yield* AppConfig
      const db = yield* Database
      const store = yield* AgentStore
      const names = yield* AgentNames
      const signing = yield* SigningRequests
      const operations = yield* OwnerOperations
      const audit = yield* AuditLog
      const events = yield* EventLog
      const analytics = yield* Analytics
      const scope = yield* Effect.scope
      const registry = deployment.erc8004?.identityRegistry

      const accountOf = (userId: string) =>
        db.select({ address: accounts.address }).from(accounts)
          .where(eq(accounts.userId, userId as `user_${string}`))
          .pipe(Effect.orDie, Effect.map(([row]) => row?.address as Address | undefined))

      // Writes the listing on the agent's name, with its event, audit entry and analytics.
      const record = Effect.fnUntraced(function*(
        userId: UserId,
        agentId: string,
        erc8004Id: bigint,
        atLock: boolean
      ) {
        if (registry === undefined) return
        yield* names.sync(agentId, {
          create: false,
          listing: listingRef(deployment.chainId, registry, erc8004Id.toString())
        })
        yield* db.transaction((tx) =>
          Effect.gen(function*() {
            yield* audit.record(tx, {
              userId,
              actor: "user",
              via: "web",
              action: "agent.list",
              target: { type: "agent", id: agentId },
              outcome: "allowed",
              summary: `Listed on ERC-8004 as agent ${erc8004Id}`
            })
            yield* events.append(tx, {
              _tag: "AgentListed",
              agentId: agentId as AgentId,
              erc8004Id: erc8004Id.toString()
            }, { userId, account: null })
          })
        ).pipe(Effect.orDie)
        yield* events.wake
        yield* analytics.capture(userId, { _tag: "agent_listed", at_lock: atLock }, {
          id: `${agentId}:erc8004`,
          at: yield* DateTime.now
        })
      })

      const toRequest = Effect.fnUntraced(function*(row: SigningRequestRow) {
        return new ListingRequest({
          id: row.id as SigningRequestId,
          options: yield* signing.webAuthnOptions(row),
          agentName: row.payload["name"]!,
          deploysAccount: row.deploysAccount,
          expiresAt: row.expiresAt
        })
      })

      const prepare = Effect.fn("Erc8004Listings.prepare")(function*(
        owner: Owner,
        agentId: AgentId,
        requestId: string
      ) {
        if (registry === undefined) return yield* new Forbidden()
        const agent = yield* store.get(agentId as `agent_${string}`)
        if (agent === undefined || agent.userId !== owner.id) {
          return yield* new NotFound({ resource: "agent", id: agentId })
        }
        const name = (yield* names.namesOf(owner.id))[agentId]
        if (name === undefined) return yield* new NotFound({ resource: "name", id: agentId })
        const profile = yield* names.profile(name.slice(0, -(NAME_PARENT.length + 1)))
        if (!profile.public || profile.erc8004 !== null) return yield* new Forbidden()

        const existing = yield* signing.findPrepared(owner, requestId, (payload) => payload["agentId"] === agentId)
        if (Option.isSome(existing)) return yield* toRequest(existing.value)

        const uri = registrationUriOf(config.apiOrigin, agentArtSeed(owner.account, agent.lane))
        const row = yield* signing.create(owner, {
          requestId,
          kind: "erc8004",
          payload: { agentId, name, uri },
          calls: [registerCall(registry, uri)]
        })
        return yield* toRequest(row)
      })

      const confirm = Effect.fn("Erc8004Listings.confirm")(function*(
        owner: Owner,
        id: SigningRequestId,
        credential: typeof AuthenticationCredential.Type
      ) {
        const { passkey, request } = yield* signing.claim(owner, id, "erc8004", credential)
        const userOpHash = yield* operations.send(passkey, request.userOperation, credential, {
          userId: owner.id,
          kind: "owner",
          priority: "yours"
        })
        yield* Effect.gen(function*() {
          const receipt = yield* operations.wait(passkey, userOpHash).pipe(Effect.option)
          if (registry === undefined || Option.isNone(receipt) || !receipt.value.success) {
            return yield* Effect.logWarning("An agent's ERC-8004 listing didn't land").pipe(
              Effect.annotateLogs({ "user_op.hash": userOpHash })
            )
          }
          const erc8004Id = registeredIn(receipt.value.logs, registry, owner.account as Hex, request.payload["uri"]!)
          if (erc8004Id === null) return yield* Effect.logWarning("A listing's receipt held no Registered event")
          yield* record(owner.id, request.payload["agentId"]!, erc8004Id, false)
        }).pipe(Effect.forkIn(scope))
      })

      const afterLock = Effect.fn("Erc8004Listings.afterLock")(function*(agentId: string) {
        if (registry === undefined) return
        const agent = yield* store.get(agentId as `agent_${string}`)
        if (agent === undefined) return
        const account = yield* accountOf(agent.userId)
        if (account === undefined) return
        const uri = registrationUriOf(config.apiOrigin, agentArtSeed(account, agent.lane))

        const logs = yield* chain.use("erc8004 listings", async (client) => {
          const latest = await client.getBlockNumber()
          return client.getContractEvents({
            address: registry,
            abi: erc8004Abi,
            eventName: "Registered",
            args: { owner: account as Hex },
            fromBlock: latest > LOCK_LOOKBACK_BLOCKS ? latest - LOCK_LOOKBACK_BLOCKS : BigInt(0),
            toBlock: latest
          })
        }).pipe(Effect.orElseSucceed(() => []))
        const erc8004Id = registeredIn(logs, registry, account as Hex, uri)
        if (erc8004Id !== null) yield* record(agent.userId as UserId, agentId, erc8004Id, true)
      })

      const registrationFile = Effect.fn("Erc8004Listings.registrationFile")(function*(seed: string) {
        const match = /^(0x[0-9a-f]{40})-(\d+)$/.exec(seed.toLowerCase())
        if (!isArtSeed(seed.toLowerCase()) || match === null) {
          return yield* new NotFound({ resource: "agent", id: seed })
        }
        const [found] = yield* db.select({ agentId: agents.id, userId: agents.userId, name: agents.name }).from(agents)
          .innerJoin(accounts, eq(accounts.userId, agents.userId))
          .where(and(sql`lower(${accounts.address}) = ${match[1]!}`, eq(agents.lane, Number(match[2]))))
          .pipe(Effect.orDie)
        if (found === undefined) return yield* new NotFound({ resource: "agent", id: seed })

        const name = (yield* names.namesOf(found.userId as UserId))[found.agentId]
        // Removed, or its name turned off: a token can't be burnt, so a listed agent's file stays and says it's inactive.
        if (name === undefined) {
          const listed = yield* db.select({
            chainId: erc8004Listings.chainId,
            registry: erc8004Listings.registry,
            tokenId: erc8004Listings.tokenId
          }).from(erc8004Listings).where(eq(erc8004Listings.agentId, found.agentId)).pipe(Effect.orDie)
          if (listed.length === 0) return yield* new NotFound({ resource: "agent", id: seed })
          return {
            type: REGISTRATION_TYPE,
            name: found.name,
            description: "This agent no longer trades on bluechip.",
            image: `${config.apiOrigin}/art/butterfly/${seed.toLowerCase()}.png`,
            services: [],
            active: false,
            registrations: listed.map((row) => ({
              agentId: Number(row.tokenId),
              agentRegistry: `eip155:${row.chainId}:${row.registry}`
            })),
            supportedTrust: []
          }
        }
        const label = name.slice(0, -(NAME_PARENT.length + 1))
        const profile = yield* names.profile(label)
        return {
          type: REGISTRATION_TYPE,
          name: agentNameOf(label),
          description: profile.public && profile.can.length > 0 ?
            rulesProse(profile.can) :
            "An agent on bluechip, trading within rules Base enforces.",
          image: profile.avatar,
          services: [
            { name: "web", endpoint: `${config.publicOrigin}/agent/${label}` },
            { name: "ENS", endpoint: agentNameOf(label), version: "v1" }
          ],
          active: profile.erc8004?.active ?? false,
          registrations: profile.erc8004 === null ? [] : [{
            agentId: Number(profile.erc8004.agentId),
            agentRegistry: profile.erc8004.registry
          }],
          supportedTrust: ["reputation"],
          bluechip: {
            account: profile.account,
            sessionKey: profile.sessionKey,
            terms: profile.terms,
            guard: profile.guard,
            rules: profile.rules
          }
        }
      })

      const domainRegistrations = db.select({
        chainId: erc8004Listings.chainId,
        registry: erc8004Listings.registry,
        tokenId: erc8004Listings.tokenId
      }).from(erc8004Listings).orderBy(erc8004Listings.listedAt).pipe(
        Effect.orDie,
        Effect.map((rows) =>
          rows.map((row) => ({ agentId: Number(row.tokenId), agentRegistry: `eip155:${row.chainId}:${row.registry}` }))
        ),
        Effect.withSpan("Erc8004Listings.domainRegistrations")
      )

      return Erc8004Listings.of({ prepare, confirm, afterLock, registrationFile, domainRegistrations })
    })
  )
}
