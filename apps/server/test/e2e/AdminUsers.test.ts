import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { TestServer } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

layer(TestUsers.layer.pipe(Layer.provideMerge(TestServer("cluster_e2e_admin_users"))), {
  excludeTestServices: true,
  timeout: "60 seconds"
})("admin users", (it) => {
  describe("GET /api/admin/users", () => {
    it.effect("by id: that user, with their account's address", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const user = yield* users.make
        const admin = yield* users.admin("admin")

        const found = yield* admin.client.admin.users({ query: { q: user.id } })

        assert.deepStrictEqual(
          [found.items.map((each) => [each.id, each.address, each.displayName]), found.nextPageToken],
          [[[user.id, user.account, null]], null]
        )
      }))

    it.effect("by address, in lowercase and with spaces around it: that user", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const user = yield* users.make
        const admin = yield* users.admin("admin")

        const found = yield* admin.client.admin.users({ query: { q: ` ${user.account.toLowerCase()} ` } })

        assert.deepStrictEqual(found.items.map((each) => each.id), [user.id])
      }))

    it.effect("by the start of a display name, in another case: the users it starts", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const prefix = `Ada${crypto.randomUUID().slice(0, 8)}`
        const first = yield* users.make
        const second = yield* users.make
        const other = yield* users.make
        yield* first.client.account.setDisplayName({ payload: { displayName: `${prefix} Lovelace` } })
        yield* second.client.account.setDisplayName({ payload: { displayName: `${prefix}x` } })
        yield* other.client.account.setDisplayName({ payload: { displayName: `Not ${prefix}` } })
        const admin = yield* users.admin("admin")

        const found = yield* admin.client.admin.users({ query: { q: prefix.toLowerCase() } })

        assert.deepStrictEqual(found.items.map((each) => each.id), [second.id, first.id])
      }))

    it.effect("an underscore: matched as written, not as a wildcard", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const prefix = `Wild${crypto.randomUUID().slice(0, 8)}`
        const underscored = yield* users.make
        const lettered = yield* users.make
        yield* underscored.client.account.setDisplayName({ payload: { displayName: `${prefix}_x` } })
        yield* lettered.client.account.setDisplayName({ payload: { displayName: `${prefix}ax` } })
        const admin = yield* users.admin("admin")

        const found = yield* admin.client.admin.users({ query: { q: `${prefix}_` } })

        assert.deepStrictEqual(found.items.map((each) => each.id), [underscored.id])
      }))

    it.effect("pages: newest first, then the next page from its token", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const prefix = `Page${crypto.randomUUID().slice(0, 8)}`
        const made = []
        for (let n = 0; n < 3; n++) {
          const user = yield* users.make
          yield* user.client.account.setDisplayName({ payload: { displayName: `${prefix} ${n}` } })
          made.push(user.id)
        }
        const admin = yield* users.admin("admin")

        const first = yield* admin.client.admin.users({ query: { q: prefix, pageSize: 2 } })
        const second = yield* admin.client.admin.users({
          query: { q: prefix, pageSize: 2, pageToken: first.nextPageToken! }
        })

        assert.deepStrictEqual(
          [first.items.map((each) => each.id), second.items.map((each) => each.id), second.nextPageToken],
          [[made[2], made[1]], [made[0]], null]
        )
      }))

    it.effect("support may search too", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const user = yield* users.make
        const support = yield* users.admin("support")

        const found = yield* support.client.admin.users({ query: { q: user.id } })

        assert.deepStrictEqual(found.items.map((each) => each.id), [user.id])
      }))

    it.effect("a search isn't in the user's audit log", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const user = yield* users.make
        const admin = yield* users.admin("admin")

        yield* admin.client.admin.users({ query: { q: user.id } })
        const log = yield* user.client.audit.list({ query: {} })

        assert.deepStrictEqual(log.items.map((entry) => entry.action), ["auth.signIn", "account.create"])
      }))

    it.effect("a user's own session: unauthenticated", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make

        const refused = yield* user.client.admin.users({ query: {} }).pipe(Effect.flip)

        assert.strictEqual(refused._tag, "Unauthenticated")
      }))
  })

  describe("GET /api/admin/auth/me", () => {
    it.effect("support: their name and role", () =>
      Effect.gen(function*() {
        const support = yield* (yield* TestUsers).admin("support")

        const me = yield* support.client.adminAuth.me()

        assert.deepStrictEqual([me.id, me.name, me.role], [support.id, "Test support", "support"])
      }))
  })
})
