// Account recovery for API tests, through the API as the web app goes: a user's recovery passkey set up (Face ID
// confirms the owner operation locking its sessions) and waited on until it is active; a browser signed in with it
// (the recovery cookie) from an address of its own, since recovery's steps are limited per address in the shared
// store; and a recovery asked for from that browser with a new passkey, waited on until it landed.
import { BluechipApi } from "@bluechip/domain/Api"
import type { Recovering } from "@bluechip/domain/recovery/Recovery"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as HttpApiClient from "effect/http-api/HttpApiClient"
import type * as Cookies from "effect/http/Cookies"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as Layer from "effect/Layer"
import * as Ref from "effect/Ref"
import * as Schedule from "effect/Schedule"
import { origin } from "./TestConfig.ts"
import { type TestPasskey, testPasskey } from "./TestPasskey.ts"
import type { TestUser } from "./TestUsers.ts"

/** A recovery asked for and on chain: the recovering browser, the device's new passkey and what it sees. */
export interface TestRecoveryRequest {
  readonly client: TestUser["client"]
  readonly newPasskey: TestPasskey
  readonly recovering: Recovering
}

/** Sets up recovery keys and asks for recoveries. */
export class TestRecovery extends Context.Service<TestRecovery, {
  /** The user's recovery passkey, set up and active on chain. */
  readonly setUp: (user: TestUser) => Effect.Effect<TestPasskey>
  /** A browser signed in with the recovery passkey: its client carries the recovery cookie. */
  readonly signIn: (recoveryKey: TestPasskey) => Effect.Effect<TestUser["client"]>
  /** A recovery asked for with a new passkey and signed by the recovery passkey, once its request landed. */
  readonly request: (recoveryKey: TestPasskey) => Effect.Effect<TestRecoveryRequest>
}>()("@bluechip/server/test/TestRecovery") {
  static readonly layer = Layer.effect(
    TestRecovery,
    Effect.gen(function*() {
      const http = yield* HttpClient.HttpClient

      const setUp = Effect.fnUntraced(function*(user: TestUser) {
        const recoveryKey = testPasskey(origin, "localhost")
        const ceremony = yield* user.client.accountRecovery.keyOptions().pipe(Effect.orDie)
        const change = yield* user.client.accountRecovery.setUp({
          payload: {
            requestId: crypto.randomUUID() as never,
            challengeId: ceremony.challengeId,
            credential: recoveryKey.register(ceremony.options["challenge"] as string)
          }
        }).pipe(Effect.orDie)
        yield* user.client.accountRecovery.confirmKey({
          params: { id: change.id },
          payload: { credential: user.passkey.assert(change.options["challenge"] as string) }
        }).pipe(Effect.orDie)
        yield* user.client.accountRecovery.get().pipe(
          Effect.orDie,
          Effect.repeat({
            until: (recovery) => recovery.key?.status === "active",
            schedule: Schedule.spaced("250 millis"),
            times: 40
          })
        )
        return recoveryKey
      })

      const signIn = Effect.fnUntraced(function*(recoveryKey: TestPasskey) {
        const address = `198.51.100.${Math.floor(Math.random() * 250) + 1}-${crypto.randomUUID()}`
        const cookies = yield* Ref.make<ReadonlyArray<Cookies.Cookie>>([])
        const client = yield* HttpApiClient.make(BluechipApi, {
          transformClient: (client) =>
            client.pipe(
              HttpClient.mapRequest(HttpClientRequest.setHeader("x-forwarded-for", address)),
              HttpClient.withCookiesRef(cookies)
            )
        }).pipe(Effect.provideService(HttpClient.HttpClient, http))
        const ceremony = yield* client.recovery.options().pipe(Effect.orDie)
        yield* client.recovery.signIn({
          payload: {
            challengeId: ceremony.challengeId,
            credential: recoveryKey.assert(ceremony.options["challenge"] as string)
          }
        }).pipe(Effect.orDie)
        return client
      })

      const request = Effect.fnUntraced(function*(recoveryKey: TestPasskey) {
        const client = yield* signIn(recoveryKey)
        const newPasskey = testPasskey(origin, "localhost")
        const ceremony = yield* client.recovering.passkeyOptions().pipe(Effect.orDie)
        const signing = yield* client.recovering.request({
          payload: {
            challengeId: ceremony.challengeId,
            credential: newPasskey.register(ceremony.options["challenge"] as string)
          }
        }).pipe(Effect.orDie)
        yield* client.recovering.confirm({
          params: { id: signing.id },
          payload: { credential: recoveryKey.assert(signing.options["challenge"] as string) }
        }).pipe(Effect.orDie)
        const recovering = yield* client.recovering.get().pipe(
          Effect.orDie,
          Effect.repeat({
            until: (current) => current.request?.status !== "requesting",
            schedule: Schedule.spaced("250 millis"),
            times: 40
          })
        )
        return { client, newPasskey, recovering }
      })

      return TestRecovery.of({ setUp, signIn, request })
    })
  )
}
