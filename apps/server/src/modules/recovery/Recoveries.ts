import type { Call } from "@bluechip/chain/account/Owners"
import {
  callHashOf,
  cancelHashesCall,
  RECOVERY_DELAY_SECONDS,
  RECOVERY_WINDOW_SECONDS,
  recoveryCalls,
  requestCall,
  requestedAt
} from "@bluechip/chain/account/Recovery"
import { ChainClient } from "@bluechip/chain/ChainClient"
import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import type { Me } from "@bluechip/domain/Account"
import type { RecoveringUser } from "@bluechip/domain/Auth"
import { Conflict, NotFound, SignatureRejected, type Unavailable } from "@bluechip/domain/Errors"
import { LiveEvent } from "@bluechip/domain/Events"
import type { Address, PasskeyId, RecoveryRequestId, SessionId, UserId } from "@bluechip/domain/Ids"
import { type CancelledFrom, isDue, isExpired, Recovering, RecoverySigning } from "@bluechip/domain/recovery/Recovery"
import { type AuthenticationCredential, Ceremony, type RegistrationCredential } from "@bluechip/domain/WebAuthn"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import type { Hex } from "viem"
import { privateKeyToAccount } from "viem/accounts"
import { AppConfig } from "../../config/AppConfig.ts"
import { Database, type Transaction } from "../../platform/db/Database.ts"
import { EventLog } from "../../platform/eventlog/EventLog.ts"
import { decryptKey } from "../../platform/keys/Sealing.ts"
import { LiveEvents } from "../../platform/live/LiveEvents.ts"
import { count, Recovery as RecoveryMetric, UsersSignedIn } from "../../platform/telemetry/Metrics.ts"
import { Accounts } from "../accounts/Accounts.ts"
import { Analytics } from "../analytics/Analytics.ts"
import { AuditLog } from "../audit/AuditLog.ts"
import { Challenges } from "../auth/Challenges.ts"
import { passkeyLabel } from "../auth/PasskeyLabel.ts"
import { Sessions } from "../auth/Sessions.ts"
import { deviceOf } from "../auth/UserAgents.ts"
import { WebAuthn } from "../auth/WebAuthn.ts"
import { challengeOf, OwnerOperations } from "../signing/OwnerOperations.ts"
import { RecoveryOperations } from "./RecoveryOperations.ts"
import { type RecoveryRequestRow, RecoveryStore, type StoredKey } from "./RecoveryStore.ts"

// SimpleWebAuthn leaves unset options as `undefined`, which is not JSON; send them as the browser will read them.
const toJson = (options: object): Record<string, unknown> => JSON.parse(JSON.stringify(options))

// Long enough to read what is asked and touch the recovery passkey; short enough that gas prices still hold.
const SIGNING_WINDOW = { minutes: 2 }

/**
 * Recoveries of accounts: signing in with the recovery passkey, asking for a recovery (this device's new passkey
 * replaces the account's owners), cancelling one during its 48-hour wait (bluechip's guard key sends the cancel, so it
 * needs no Face ID), and making it once due. Requests and recoveries are recovery passkey operations, prepared here and
 * signed in the browser; each is followed to its receipt (and again after a restart), told on every channel and
 * audited.
 */
export class Recoveries extends Context.Service<Recoveries, {
  /** The WebAuthn options for signing in with a recovery passkey. */
  readonly signInOptions: Effect.Effect<Ceremony>
  /** Checks the recovery passkey's sign-in and starts a recovery session; returns its token for the cookie. */
  readonly signIn: (input: {
    readonly challengeId: string
    readonly credential: typeof AuthenticationCredential.Type
    readonly userAgent: string | undefined
  }) => Effect.Effect<
    { readonly token: string; readonly expiresAt: DateTime.Utc; readonly recovering: Recovering },
    SignatureRejected
  >
  readonly get: (user: RecoveringUser["Service"]) => Effect.Effect<Recovering>
  /** The WebAuthn options for creating this device's new passkey. */
  readonly passkeyOptions: (user: RecoveringUser["Service"]) => Effect.Effect<Ceremony>
  /** Checks the new passkey and prepares the request for the recovery passkey to sign. */
  readonly request: (user: RecoveringUser["Service"], input: {
    readonly challengeId: string
    readonly credential: typeof RegistrationCredential.Type
    readonly userAgent: string | undefined
  }) => Effect.Effect<RecoverySigning, SignatureRejected | Conflict | Unavailable>
  /** Prepares the recovery itself, once due, for the recovery passkey to sign. */
  readonly execute: (user: RecoveringUser["Service"]) => Effect.Effect<RecoverySigning, Conflict | Unavailable>
  /** Sends a prepared step the recovery passkey signed. */
  readonly confirm: (
    user: RecoveringUser["Service"],
    id: RecoveryRequestId,
    credential: typeof AuthenticationCredential.Type
  ) => Effect.Effect<Recovering, NotFound | Conflict | SignatureRejected | Unavailable>
  /**
   * Cancels the recovery waiting out its delay, and every other request open onchain for the account (one sent
   * outside bluechip included), with the guard key; waits until the cancel landed.
   */
  readonly cancel: (userId: UserId, from: CancelledFrom) => Effect.Effect<void, Conflict | Unavailable>
  /**
   * The account's call cancelling every recovery request still open onchain, for an owner operation to carry (removing
   * a recovery key leaves none behind for a later key to use); none when there is nothing open.
   */
  readonly cancelOpen: (userId: UserId) => Effect.Effect<ReadonlyArray<Call>>
  /**
   * Marks an open recovery cancelled without sending anything (its recovery key's sessions were revoked); call it in
   * the transaction of the key's removal, which its notification joins.
   */
  readonly abandon: (userId: UserId) => Effect.Effect<void>
  /**
   * Signs the device that made the recovery in with its new passkey, once the recovery landed, and ends its recovery
   * sign-in. `Conflict` before it landed, and for any other recovery sign-in.
   */
  readonly signInRecovered: (user: RecoveringUser["Service"], userAgent: string | undefined) => Effect.Effect<
    { readonly token: string; readonly expiresAt: DateTime.Utc; readonly me: Me },
    Conflict
  >
}>()("@bluechip/server/Recoveries") {
  static readonly layer = Layer.effect(
    Recoveries,
    Effect.gen(function*() {
      const config = yield* AppConfig
      const chain = yield* ChainClient
      const deployment = yield* ChainDeployment
      const accounts = yield* Accounts
      const challenges = yield* Challenges
      const webAuthn = yield* WebAuthn
      const sessions = yield* Sessions
      const owners = yield* OwnerOperations
      const operations = yield* RecoveryOperations
      const store = yield* RecoveryStore
      const db = yield* Database
      const events = yield* EventLog
      const audit = yield* AuditLog
      const live = yield* LiveEvents
      const scope = yield* Effect.scope
      const analytics = yield* Analytics

      const changed = (userId: string) => live.publish(LiveEvent.cases.AccountChanged.make({}), userId as UserId)

      const SUMMARIES = {
        requested: "A recovery key asked to replace your passkeys",
        completed: "Your passkeys were replaced by recovery",
        cancelled: "A recovery was cancelled"
      } as const

      // The step's audit entry and event (its notification is made from it), in the step's transaction.
      const recorded = Effect.fnUntraced(function*(
        tx: Transaction,
        row: RecoveryRequestRow,
        action: "requested" | "completed" | "cancelled",
        from?: CancelledFrom
      ) {
        const userId = row.userId as UserId
        const recoveryId = row.id as RecoveryRequestId
        yield* audit.record(tx, {
          userId,
          actor: "user",
          via: from === "telegram" ? "telegram" : "web",
          action: action === "requested" ?
            "recovery.request" :
            action === "completed" ?
            "recovery.complete" :
            "recovery.cancel",
          target: { type: "recovery", id: row.id },
          outcome: "allowed",
          summary: SUMMARIES[action]
        })
        yield* events.append(
          tx,
          action === "requested"
            ? { _tag: "RecoveryRequested", recoveryId, dueAt: row.executableAt! }
            : action === "completed"
            ? { _tag: "RecoveryCompleted", recoveryId, userOpHash: row.userOpHash ?? "" }
            : { _tag: "RecoveryCancelled", recoveryId, via: from ?? "app" },
          { userId, account: null }
        )
      })

      // Told once the step commits: live, measured and to analytics.
      const told = Effect.fnUntraced(function*(
        row: RecoveryRequestRow,
        action: "requested" | "completed" | "cancelled",
        from?: CancelledFrom
      ) {
        yield* events.wake
        yield* count(RecoveryMetric, { change: action === "requested" ? "started" : action })
        yield* analytics.capture(row.userId as UserId, {
          _tag: action === "requested" ? "recovery_started" : `recovery_${action}`,
          by: from === "telegram" ? "telegram" : "device"
        }, { id: `${row.id}:${action}` })
        yield* changed(row.userId)
      })

      // The recovery passkey's session and guard, as locked on the account.
      const grantsOf = Effect.fnUntraced(function*(stored: StoredKey) {
        const built = operations.sessions({
          id: stored.key.id,
          recoveryKey: stored.passkey.publicKey as Hex,
          guard: stored.key.guardAddress as Hex
        })
        const signer = yield* accounts.ownerPasskey(stored.key.userId as UserId)
        return {
          recovery: yield* operations.grant(signer, built.recovery),
          guard: yield* operations.grant(signer, built.guard)
        }
      })

      const requestOf = Effect.fnUntraced(function*(userId: UserId) {
        const row = yield* store.latest(userId)
        return Option.isNone(row) ? null : yield* store.toRequest(row.value)
      })

      const get = Effect.fn("Recoveries.get")(function*(user: RecoveringUser["Service"]) {
        return new Recovering({ account: user.account, request: yield* requestOf(user.id) })
      })

      // The user's recovery key in force, which must be the passkey signed in.
      const activeKey = Effect.fnUntraced(function*(user: RecoveringUser["Service"]) {
        const stored = yield* store.keyOf(user.id)
        if (Option.isNone(stored) || stored.value.key.status !== "active" || stored.value.passkey.id !== user.passkey) {
          return yield* new Conflict({ reason: "noRecoveryKey" })
        }
        return stored.value
      })

      const settle = Effect.fnUntraced(function*(row: RecoveryRequestRow) {
        const userId = row.userId as UserId
        const signer = yield* accounts.ownerPasskey(userId)
        const outcome = yield* owners.wait(signer, row.userOpHash as Hex).pipe(Effect.result)
        const now = yield* DateTime.now

        // Every process follows the recoveries in flight: only the one whose step lands (`moveRequest`) tells of it.
        if (row.status === "requesting") {
          if (outcome._tag === "Failure" || !outcome.success.success) {
            const failed = yield* db.transaction(Effect.fnUntraced(function*(tx) {
              const moved = yield* store.moveRequest(tx, row, { status: "failed", userOpHash: null })
              if (Option.isSome(moved)) {
                yield* accounts.savePasskey(row.newPasskeyId, { status: "removed", removedAt: now })
              }
              return Option.isSome(moved)
            })).pipe(Effect.orDie)
            if (failed) yield* changed(userId)
            return
          }
          // The delay counts from the block that recorded the request, as the policy reads it.
          const at = yield* requestedAt(signer.account as Hex, row.calls[0] as Call).pipe(
            Effect.provideService(ChainClient, chain)
          )
          const executableAt = DateTime.add(
            at === undefined ? now : DateTime.makeUnsafe(at * 1000),
            { seconds: RECOVERY_DELAY_SECONDS }
          )
          const saved = yield* db.transaction(Effect.fnUntraced(function*(tx) {
            const moved = yield* store.moveRequest(tx, row, { status: "waiting", executableAt, userOpHash: null })
            if (Option.isSome(moved)) yield* recorded(tx, moved.value, "requested")
            return moved
          })).pipe(Effect.orDie)
          if (Option.isSome(saved)) yield* told(saved.value, "requested")
          return
        }

        // The recovery itself. With no receipt it never went through: it waits again. One that reverted used its
        // request, so it can't be made again.
        if (outcome._tag === "Failure" || !outcome.success.success) {
          const status = outcome._tag === "Failure" ? "waiting" : "failed"
          const moved = yield* store.moveRequest(db, row, { status, userOpHash: null })
          if (Option.isSome(moved)) yield* changed(userId)
          return
        }
        const completed = yield* db.transaction(Effect.fnUntraced(function*(tx) {
          const moved = yield* store.moveRequest(tx, row, { status: "completed", executedAt: now, userOpHash: null })
          if (Option.isNone(moved)) return moved
          for (const old of yield* accounts.owners(userId)) {
            yield* accounts.savePasskey(old.id, { status: "removed", removedAt: now })
          }
          yield* accounts.savePasskey(row.newPasskeyId, { status: "active" })
          // Every device is signed out but the one that made it, which signs in with its new passkey next.
          yield* sessions.signOutAll(userId, row.executedBy === null ? undefined : row.executedBy as SessionId)
          yield* recorded(tx, { ...moved.value, userOpHash: row.userOpHash }, "completed")
          return moved
        })).pipe(Effect.orDie)
        if (Option.isSome(completed)) yield* told(completed.value, "completed")
      })

      const track = (row: RecoveryRequestRow) =>
        settle(row).pipe(
          Effect.catchCause((cause) => Effect.logWarning(`Recovery ${row.id} settle failed`, cause)),
          Effect.forkIn(scope),
          Effect.asVoid
        )

      for (const row of (yield* store.inFlight).requests) yield* track(row)

      const signInOptions = Effect.gen(function*() {
        const options = yield* webAuthn.authenticationOptions
        const challengeId = yield* challenges.issue("recovery", options.challenge)
        return new Ceremony({ challengeId, options: toJson(options) })
      })

      const signIn = Effect.fn("Recoveries.signIn")(
        function*(input: {
          readonly challengeId: string
          readonly credential: typeof AuthenticationCredential.Type
          readonly userAgent: string | undefined
        }) {
          const challenge = yield* challenges.consume("recovery", input.challengeId)
          const found = yield* accounts.findPasskey(input.credential.id)
          if (Option.isNone(found) || found.value.role !== "recovery" || found.value.status !== "active") {
            return yield* new SignatureRejected({ reason: "unknownPasskey" })
          }
          const passkey = found.value
          const counter = yield* webAuthn.verifyAuthentication(input.credential, challenge, passkey)
          yield* accounts.recordPasskeyUse(passkey.id, counter)

          const userId = passkey.userId as UserId
          const session = yield* sessions.create({
            userId,
            passkeyId: passkey.id as PasskeyId,
            device: deviceOf(input.userAgent),
            scope: "recovery"
          })
          yield* count(UsersSignedIn, { method: "recovery", outcome: "ok" })
          const { account } = yield* accounts.ownerPasskey(userId)
          return {
            token: session.token,
            expiresAt: session.expiresAt,
            recovering: new Recovering({ account: account as Address, request: yield* requestOf(userId) })
          }
        },
        Effect.tapErrorTag("SignatureRejected", () => count(UsersSignedIn, { method: "recovery", outcome: "rejected" }))
      )

      const passkeyOptions = Effect.fn("Recoveries.passkeyOptions")(function*(user: RecoveringUser["Service"]) {
        const known = yield* accounts.owners(user.id)
        const options = yield* webAuthn.registrationOptions(undefined, { exclude: known })
        const challengeId = yield* challenges.issue("recovery", options.challenge)
        return new Ceremony({ challengeId, options: toJson(options) })
      })

      // Stores the step prepared for the recovery passkey and the WebAuthn request that signs it.
      const prepareSigning = Effect.fnUntraced(function*(
        row: RecoveryRequestRow,
        stored: StoredKey,
        action: "request" | "execute",
        calls: ReadonlyArray<Call>
      ) {
        const { recovery } = yield* grantsOf(stored)
        const prepared = yield* operations.prepare(recovery, stored.passkey, calls)
        const expiresAt = DateTime.add(yield* DateTime.now, SIGNING_WINDOW)
        yield* store.saveRequest(row.id, {
          signing: action,
          userOperation: prepared.userOperation,
          hash: prepared.challenge,
          signingExpiresAt: expiresAt
        })
        return new RecoverySigning({
          id: row.id as RecoveryRequestId,
          action,
          expiresAt,
          options: {
            challenge: challengeOf(prepared.challenge),
            rpId: config.rpId,
            allowCredentials: [{
              id: stored.passkey.credentialId,
              type: "public-key",
              transports: stored.passkey.transports
            }],
            userVerification: "required",
            timeout: 120_000
          }
        })
      })

      const request = Effect.fn("Recoveries.request")(function*(user: RecoveringUser["Service"], input: {
        readonly challengeId: string
        readonly credential: typeof RegistrationCredential.Type
        readonly userAgent: string | undefined
      }) {
        const stored = yield* activeKey(user)
        const latest = yield* store.latest(user.id)
        const open = Option.isSome(latest) &&
          ["requesting", "waiting", "executing"].includes(latest.value.status)
        if (open) return yield* new Conflict({ reason: "recoveryPending" })

        const challenge = yield* challenges.consume("recovery", input.challengeId)
        const passkey = yield* webAuthn.verifyRegistration(input.credential, challenge)
        if (Option.isSome(yield* accounts.findPasskey(passkey.credentialId))) {
          return yield* new SignatureRejected({ reason: "invalid" })
        }
        const newOwner = yield* accounts.insertPasskey(user.id, {
          passkey,
          label: passkeyLabel({
            aaguid: passkey.aaguid,
            userAgent: input.userAgent,
            taken: (yield* accounts.owners(user.id)).flatMap((owner) => owner.label ?? [])
          }),
          role: "owner"
        })
        const calls = recoveryCalls({
          newOwner: passkey.publicKey,
          oldOwners: (yield* accounts.owners(user.id)).map((owner) => owner.publicKey as Hex)
        })
        const row = yield* store.insertRequest({
          userId: user.id,
          recoveryKeyId: stored.key.id,
          newPasskeyId: newOwner.id,
          calls
        })
        return yield* prepareSigning(row, stored, "request", [requestCall(deployment, calls)])
      })

      const execute = Effect.fn("Recoveries.execute")(function*(user: RecoveringUser["Service"]) {
        const stored = yield* activeKey(user)
        const latest = yield* store.latest(user.id)
        if (Option.isNone(latest) || latest.value.status !== "waiting") {
          return yield* new Conflict({ reason: "noRecoveryRequest" })
        }
        const now = yield* DateTime.now
        const timing = { status: "waiting" as const, executableAt: latest.value.executableAt }
        if (!isDue(timing, now)) return yield* new Conflict({ reason: "recoveryNotDue" })
        // The policy refuses an owner change this late, so the recovery ends here and has to be asked for again.
        if (isExpired(timing, now)) {
          yield* abandon(user.id)
          return yield* new Conflict({ reason: "recoveryExpired" })
        }
        return yield* prepareSigning(latest.value, stored, "execute", latest.value.calls as ReadonlyArray<Call>)
      })

      const confirm = Effect.fn("Recoveries.confirm")(function*(
        user: RecoveringUser["Service"],
        id: RecoveryRequestId,
        credential: typeof AuthenticationCredential.Type
      ) {
        const found = yield* store.request(id)
        if (Option.isNone(found) || found.value.userId !== user.id) {
          return yield* new NotFound({ resource: "recovery", id })
        }
        const row = found.value
        const now = yield* DateTime.now
        if (
          row.signing === null || row.hash === null || row.userOperation === null || row.signingExpiresAt === null ||
          DateTime.isGreaterThan(now, row.signingExpiresAt)
        ) {
          return yield* new SignatureRejected({ reason: "challenge" })
        }
        const stored = yield* activeKey(user)
        if (credential.id !== stored.passkey.credentialId) {
          return yield* new SignatureRejected({ reason: "unknownPasskey" })
        }
        const counter = yield* webAuthn.verifyAuthentication(credential, challengeOf(row.hash as Hex), stored.passkey)
        yield* accounts.recordPasskeyUse(stored.passkey.id, counter)
        // Used once: a replayed signature finds nothing to send.
        yield* store.saveRequest(row.id, { signing: null, userOperation: null, hash: null, signingExpiresAt: null })

        const { recovery } = yield* grantsOf(stored)
        const userOpHash = yield* operations.send(user.id, recovery, stored.passkey, row.userOperation, credential)
        const saved = yield* store.saveRequest(
          row.id,
          row.signing === "request" ?
            { status: "requesting", userOpHash, requestedAt: now } :
            { status: "executing", userOpHash, executedBy: user.session as `session_${string}` }
        )
        yield* changed(user.id)
        yield* track(saved)
        return yield* get(user)
      })

      // Requests older than the delay and the window can't change the owners any more: nothing to cancel there.
      const openSince = Effect.map(
        DateTime.now,
        (now) => DateTime.subtract(now, { seconds: RECOVERY_DELAY_SECONDS + RECOVERY_WINDOW_SECONDS })
      )

      const cancelOpen = Effect.fn("Recoveries.cancelOpen")(function*(userId: UserId) {
        const open = yield* store.openOnchain(userId, yield* openSince)
        return open.length === 0 ? [] : [cancelHashesCall(deployment, open)]
      })

      const cancel = Effect.fn("Recoveries.cancel")(function*(userId: UserId, from: CancelledFrom) {
        const latest = yield* store.latest(userId)
        const row = Option.filter(latest, (request) => request.status === "waiting")
        const open = yield* store.openOnchain(userId, yield* openSince)
        const hashes = new Set<`0x${string}`>(open)
        if (Option.isSome(row)) {
          for (const call of row.value.calls as ReadonlyArray<Call>) hashes.add(callHashOf(call))
        }
        if (hashes.size === 0) return yield* new Conflict({ reason: "noRecoveryRequest" })

        // The guard key of the recovery waiting, or else of the account's recovery key: a request sent outside
        // bluechip can only come from a session of that key.
        const found = Option.isSome(row)
          ? Option.some(yield* store.key(row.value.recoveryKeyId))
          : yield* store.keyOf(userId)
        if (Option.isNone(found)) return yield* new Conflict({ reason: "noRecoveryRequest" })
        const stored = found.value
        const { guard } = yield* grantsOf(stored)
        const key = privateKeyToAccount(decryptKey(config.agentKeyEncryptionKey, stored.key.id, stored.key.guardKey))

        const hash = yield* operations.sendAsGuard(userId, guard, key, [cancelHashesCall(deployment, [...hashes])])
        const receipt = yield* owners.wait(yield* accounts.ownerPasskey(userId), hash)
        if (!receipt.success) return yield* new Conflict({ reason: "noRecoveryRequest" })
        if (Option.isNone(row)) return

        const now = yield* DateTime.now
        const saved = yield* db.transaction((tx) =>
          Effect.gen(function*() {
            const saved = yield* store.saveRequest(row.value.id, {
              status: "cancelled",
              cancelledAt: now,
              cancelledFrom: from
            })
            yield* accounts.savePasskey(row.value.newPasskeyId, { status: "removed", removedAt: now })
            yield* recorded(tx, saved, "cancelled", from)
            return saved
          })
        ).pipe(Effect.orDie)
        yield* told(saved, "cancelled", from)
      })

      const abandon = Effect.fn("Recoveries.abandon")(function*(userId: UserId) {
        const latest = yield* store.latest(userId)
        if (Option.isNone(latest) || latest.value.status !== "waiting") return
        const now = yield* DateTime.now
        const saved = yield* db.transaction((tx) =>
          Effect.gen(function*() {
            const saved = yield* store.saveRequest(latest.value.id, {
              status: "cancelled",
              cancelledAt: now,
              cancelledFrom: "app"
            })
            yield* accounts.savePasskey(saved.newPasskeyId, { status: "removed", removedAt: now })
            yield* recorded(tx, saved, "cancelled", "app")
            return saved
          })
        ).pipe(Effect.orDie)
        yield* told(saved, "cancelled", "app")
      })

      const signInRecovered = Effect.fn("Recoveries.signInRecovered")(
        function*(user: RecoveringUser["Service"], userAgent: string | undefined) {
          const latest = yield* store.latest(user.id)
          if (
            Option.isNone(latest) || latest.value.status !== "completed" || latest.value.executedBy !== user.session
          ) {
            return yield* new Conflict({ reason: "noRecoveryRequest" })
          }
          const session = yield* sessions.create({
            userId: user.id,
            passkeyId: latest.value.newPasskeyId as PasskeyId,
            device: deviceOf(userAgent)
          })
          yield* sessions.signOut(user.id, user.session).pipe(Effect.catchTag("NotFound", () => Effect.void))
          return { token: session.token, expiresAt: session.expiresAt, me: yield* accounts.me(user.id) }
        }
      )

      return Recoveries.of({
        signInRecovered,
        signInOptions,
        signIn,
        get,
        passkeyOptions,
        request,
        execute,
        cancelOpen,
        confirm,
        cancel,
        abandon
      })
    })
  )
}
