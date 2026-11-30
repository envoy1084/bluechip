import { SignatureRejected } from "@bluechip/domain/Errors"
import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { AdminAuth } from "../../src/modules/admin/AdminAuth.ts"
import { origin } from "../utils/TestConfig.ts"
import { testPasskey } from "../utils/TestPasskey.ts"
import { TestServer } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

layer(TestUsers.layer.pipe(Layer.provideMerge(TestServer("cluster_e2e_admin_auth"))), {
  excludeTestServices: true,
  timeout: "60 seconds"
})("admin auth", (it) => {
  describe("POST /api/admin/auth/enroll", () => {
    it.effect("an invited admin enrolls a passkey: signed in, the admin API answers", () =>
      Effect.gen(function*() {
        const admin = yield* (yield* TestUsers).invitedAdmin("admin")
        const passkey = testPasskey(origin, "localhost")

        const ceremony = yield* admin.client.adminAuth.enrollOptions({ payload: { code: admin.code } })
        const enrolled = yield* admin.client.adminAuth.enroll({
          payload: {
            code: admin.code,
            challengeId: ceremony.challengeId,
            credential: passkey.register(ceremony.options.challenge as string)
          }
        })
        const switches = yield* admin.client.admin.switches()

        assert.deepStrictEqual(
          [enrolled.id, enrolled.name, enrolled.role, Array.isArray(switches)],
          [admin.id, "Test admin", "admin", true]
        )
      }))

    it.effect("an invite used twice: refused", () =>
      Effect.gen(function*() {
        const admin = yield* (yield* TestUsers).invitedAdmin("admin")
        const passkey = testPasskey(origin, "localhost")
        const ceremony = yield* admin.client.adminAuth.enrollOptions({ payload: { code: admin.code } })
        yield* admin.client.adminAuth.enroll({
          payload: {
            code: admin.code,
            challengeId: ceremony.challengeId,
            credential: passkey.register(ceremony.options.challenge as string)
          }
        })

        const refused = yield* admin.client.adminAuth.enrollOptions({ payload: { code: admin.code } }).pipe(Effect.flip)

        assert.deepStrictEqual(refused, new SignatureRejected({ reason: "invalid" }))
      }))

    it.effect("a removed admin's invite: refused", () =>
      Effect.gen(function*() {
        const admin = yield* (yield* TestUsers).invitedAdmin("support")
        yield* (yield* AdminAuth).remove(admin.id)

        const refused = yield* admin.client.adminAuth.enrollOptions({ payload: { code: admin.code } }).pipe(Effect.flip)

        assert.deepStrictEqual(refused, new SignatureRejected({ reason: "invalid" }))
      }))
  })

  describe("POST /api/admin/auth/verify", () => {
    it.effect("an enrolled admin signs in with their passkey: the admin API answers", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const invited = yield* users.invitedAdmin("support")
        const passkey = testPasskey(origin, "localhost")
        const enrollment = yield* invited.client.adminAuth.enrollOptions({ payload: { code: invited.code } })
        yield* invited.client.adminAuth.enroll({
          payload: {
            code: invited.code,
            challengeId: enrollment.challengeId,
            credential: passkey.register(enrollment.options.challenge as string)
          }
        })
        const browser = yield* users.browser

        const ceremony = yield* browser.adminAuth.signInOptions()
        const signedIn = yield* browser.adminAuth.signIn({
          payload: {
            challengeId: ceremony.challengeId,
            credential: passkey.assert(ceremony.options.challenge as string)
          }
        })
        const switches = yield* browser.admin.switches()

        assert.deepStrictEqual(
          [signedIn.id, signedIn.name, signedIn.role, Array.isArray(switches)],
          [invited.id, "Test support", "support", true]
        )
      }))

    it.effect("a user's passkey: rejected, it isn't an admin's", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const user = yield* users.make
        const browser = yield* users.browser

        const ceremony = yield* browser.adminAuth.signInOptions()
        const refused = yield* browser.adminAuth.signIn({
          payload: {
            challengeId: ceremony.challengeId,
            credential: user.passkey.assert(ceremony.options.challenge as string)
          }
        }).pipe(Effect.flip)

        assert.deepStrictEqual(refused, new SignatureRejected({ reason: "unknownPasskey" }))
      }))
  })

  describe("POST /api/admin/auth/sign-out", () => {
    it.effect("signed out: the admin API answers unauthenticated", () =>
      Effect.gen(function*() {
        const admin = yield* (yield* TestUsers).invitedAdmin("admin")
        const passkey = testPasskey(origin, "localhost")
        const ceremony = yield* admin.client.adminAuth.enrollOptions({ payload: { code: admin.code } })
        yield* admin.client.adminAuth.enroll({
          payload: {
            code: admin.code,
            challengeId: ceremony.challengeId,
            credential: passkey.register(ceremony.options.challenge as string)
          }
        })

        yield* admin.client.adminAuth.signOut()
        const refused = yield* admin.client.admin.switches().pipe(Effect.flip)

        assert.strictEqual(refused._tag, "Unauthenticated")
      }))
  })
})
