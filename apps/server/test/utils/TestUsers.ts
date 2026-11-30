// Signed-in users for API tests: each a new account owned by a software passkey (`TestPasskey`),
// registered through `Accounts` and signed in through `Sessions` as the sign-up route does, holding 1 ETH for gas, with
// a typed client of the whole API carrying its session cookie. Admins likewise: added and signed in as `bin/admin.ts` does,
// or added and invited, with a client keeping the cookies the server sets, to enroll a passkey of their own.
import { Devnet } from "@bluechip/devnet/Devnet"
import { BluechipApi } from "@bluechip/domain/Api"
import type { AdminId, UserId } from "@bluechip/domain/Ids"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as HttpApiClient from "effect/http-api/HttpApiClient"
import type * as Cookies from "effect/http/Cookies"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as Layer from "effect/Layer"
import * as Ref from "effect/Ref"
import type { Hex } from "viem"
import { Accounts } from "../../src/modules/accounts/Accounts.ts"
import { AdminAuth } from "../../src/modules/admin/AdminAuth.ts"
import { Sessions } from "../../src/modules/auth/Sessions.ts"
import { origin } from "./TestConfig.ts"
import { type TestPasskey, testPasskey } from "./TestPasskey.ts"

const clientWith = (cookie: string) =>
  HttpApiClient.make(BluechipApi, {
    transformClient: HttpClient.mapRequest(HttpClientRequest.setHeader("cookie", cookie))
  })

/** A signed-in user and their client. */
export interface TestUser {
  readonly id: UserId
  readonly account: Hex
  /** The account's owner passkey: `passkey.assert(options.challenge)` confirms a request with Face ID. */
  readonly passkey: TestPasskey
  readonly client: Effect.Success<ReturnType<typeof clientWith>>
}

/** Makes signed-in users and admins. */
export class TestUsers extends Context.Service<TestUsers, {
  readonly make: Effect.Effect<TestUser>
  /** An admin (or support) signed in, and their client. */
  readonly admin: (role: "admin" | "support") => Effect.Effect<{
    readonly id: AdminId
    readonly client: Effect.Success<ReturnType<typeof clientWith>>
  }>
  /** A browser signed in as nobody: a client keeping the cookies the server sets. */
  readonly browser: Effect.Effect<Effect.Success<ReturnType<typeof clientWith>>>
  /** An admin (or support) added and invited, not signed in: the invite's code and a browser for enrolling. */
  readonly invitedAdmin: (role: "admin" | "support") => Effect.Effect<{
    readonly id: AdminId
    readonly code: string
    readonly client: Effect.Success<ReturnType<typeof clientWith>>
  }>
}>()("@bluechip/server/test/TestUsers") {
  static readonly layer = Layer.effect(
    TestUsers,
    Effect.gen(function*() {
      const accounts = yield* Accounts
      const sessions = yield* Sessions
      const auth = yield* AdminAuth
      const http = yield* HttpClient.HttpClient
      const devnet = yield* Devnet

      const make = Effect.gen(function*() {
        const passkey = testPasskey(origin, "localhost")
        const { me, passkeyId } = yield* accounts.register({
          displayName: undefined,
          label: "Test passkey",
          passkey: {
            credentialId: passkey.credentialId,
            coseKey: passkey.coseKey,
            publicKey: passkey.publicKey,
            counter: 0,
            transports: ["internal"],
            aaguid: "00000000-0000-0000-0000-000000000000",
            synced: false
          }
        })
        // Without sponsorship (the devnet's), the account pays its own gas.
        yield* devnet.anvil.setBalance(me.account.address as Hex, 10n ** 18n).pipe(Effect.orDie)
        const session = yield* sessions.create({ userId: me.user.id, passkeyId, device: "Test" })
        const client = yield* clientWith(`bluechip_session=${session.token}`).pipe(
          Effect.provideService(HttpClient.HttpClient, http)
        )
        return { id: me.user.id, account: me.account.address as Hex, passkey, client }
      })

      const admin = Effect.fnUntraced(function*(role: "admin" | "support") {
        const id = yield* auth.add(`Test ${role}`, role)
        const { token } = yield* auth.open(id)
        const client = yield* clientWith(`bluechip_admin=${token}`).pipe(
          Effect.provideService(HttpClient.HttpClient, http)
        )
        return { id, client }
      })

      // Each browser from an address of its own: sign-in steps are limited per address, as for real browsers.
      const browser = Effect.gen(function*() {
        const cookies = yield* Ref.make<ReadonlyArray<Cookies.Cookie>>([])
        const address = `198.51.100.${Math.floor(Math.random() * 250) + 1}-${crypto.randomUUID()}`
        return yield* HttpApiClient.make(BluechipApi, {
          transformClient: (client) =>
            client.pipe(
              HttpClient.mapRequest(HttpClientRequest.setHeader("x-forwarded-for", address)),
              HttpClient.withCookiesRef(cookies)
            )
        }).pipe(Effect.provideService(HttpClient.HttpClient, http))
      })

      const invitedAdmin = Effect.fnUntraced(function*(role: "admin" | "support") {
        const id = yield* auth.add(`Test ${role}`, role)
        const { code } = yield* auth.invite(id).pipe(Effect.orDie)
        return { id, code, client: yield* browser }
      })

      return TestUsers.of({ make, admin, browser, invitedAdmin })
    })
  )
}
