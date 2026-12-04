import { accountArtSeed } from "@bluechip/domain/art/Art"
import { Forbidden, NotFound } from "@bluechip/domain/Errors"
import { RequestId } from "@bluechip/domain/Ids"
import { ProfileRefused, ProfileSettings } from "@bluechip/domain/names/Profile"
import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as HttpClient from "effect/http/HttpClient"
import * as Layer from "effect/Layer"
import { EventLog } from "../../src/platform/eventlog/EventLog.ts"
import { TestServer } from "../utils/TestServer.ts"
import { TestUsers } from "../utils/TestUsers.ts"

// Names live in memory here (no Namespace key): each test claims a handle of its own.

layer(TestUsers.layer.pipe(Layer.provideMerge(TestServer("cluster_e2e_profiles"))), {
  excludeTestServices: true,
  timeout: "60 seconds"
})("public profiles", (it) => {
  const named = Effect.gen(function*() {
    const user = yield* (yield* TestUsers).make
    const handle = `prof${crypto.randomUUID().slice(0, 8)}`
    yield* user.client.names.claim({ payload: { requestId: RequestId.make(crypto.randomUUID()), handle } })
    return { user, handle }
  })

  const settings = (bio: string | null, isPublic = true, allocation = false) => ({
    payload: { requestId: RequestId.make(crypto.randomUUID()), public: isPublic, bio, allocation }
  })

  describe("POST /api/names/profile", () => {
    it.effect("made public with a bio: anyone reads it, with what it holds when shown, and told once", () =>
      Effect.gen(function*() {
        const { handle, user } = yield* named

        const saved = yield* user.client.names.setProfile(settings("  Long-term,   mostly chips. ", true, true))
        const profile = yield* user.client.public.accountProfile({ params: { handle } })
        const told = yield* (yield* EventLog).read({ userId: user.id, types: ["ProfilePublished"], limit: 10 })

        assert.deepStrictEqual(
          saved,
          new ProfileSettings({ public: true, bio: "Long-term, mostly chips.", allocation: true })
        )
        assert.deepStrictEqual(
          [profile.name, profile.bio, profile.account.toLowerCase(), profile.allocation, profile.agents],
          [`${handle}.bchip.eth`, "Long-term, mostly chips.", user.account.toLowerCase(), [], []]
        )
        assert.match(profile.avatar, new RegExp(`/art/butterfly/${accountArtSeed(user.account)}\\.png$`))
        assert.strictEqual(told.length, 1)
      }))

    it.effect("what it holds turned off: no allocation", () =>
      Effect.gen(function*() {
        const { handle, user } = yield* named

        yield* user.client.names.setProfile(settings(null, true, false))
        const profile = yield* user.client.public.accountProfile({ params: { handle } })

        assert.deepStrictEqual([profile.bio, profile.allocation], [null, null])
      }))

    it.effect("hidden again: 404 to anyone", () =>
      Effect.gen(function*() {
        const { handle, user } = yield* named
        yield* user.client.names.setProfile(settings("Hello"))

        const hidden = yield* user.client.names.setProfile(settings("Hello", false))
        const refused = yield* user.client.public.accountProfile({ params: { handle } }).pipe(Effect.flip)

        assert.deepStrictEqual(hidden, new ProfileSettings({ public: false, bio: "Hello", allocation: false }))
        assert.instanceOf(refused, NotFound)
      }))

    it.effect("422: a bio that reads as staff", () =>
      Effect.gen(function*() {
        const { user } = yield* named

        const refused = yield* user.client.names.setProfile(settings("Official support")).pipe(Effect.flip)

        assert.deepStrictEqual(refused, new ProfileRefused({ reason: "staffWords" }))
      }))

    it.effect("422: no name to carry it", () =>
      Effect.gen(function*() {
        const user = yield* (yield* TestUsers).make

        const refused = yield* user.client.names.setProfile(settings("Hello")).pipe(Effect.flip)

        assert.deepStrictEqual(refused, new ProfileRefused({ reason: "noName" }))
      }))
  })

  describe("GET /api/names/profile", () => {
    it.effect("never set: off, with no bio", () =>
      Effect.gen(function*() {
        const { user } = yield* named

        const current = yield* user.client.names.profile()

        assert.deepStrictEqual(current, new ProfileSettings({ public: false, bio: null, allocation: false }))
      }))
  })

  describe("POST /api/admin/users/:id/name", () => {
    it.effect("an admin removes a bio: gone from the profile, in the user's audit log with the reason", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const { handle, user } = yield* named
        const admin = yield* users.admin("admin")
        yield* user.client.names.setProfile(settings("Rude words"))

        yield* admin.client.admin.moderateName({
          params: { id: user.id },
          payload: { requestId: RequestId.make(crypto.randomUUID()), remove: "bio", reason: "Abusive bio" as never }
        })
        const profile = yield* user.client.public.accountProfile({ params: { handle } })
        const log = yield* user.client.audit.list({ query: {} })
        const entry = log.items.find((each) => each.action === "name.bioRemoved")

        assert.strictEqual(profile.bio, null)
        assert.deepStrictEqual([entry?.actor, entry?.reason], ["admin", "Abusive bio"])
      }))

    it.effect("an admin removes a name: released, its profile gone", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const { handle, user } = yield* named
        const admin = yield* users.admin("admin")
        yield* user.client.names.setProfile(settings("Hello"))

        yield* admin.client.admin.moderateName({
          params: { id: user.id },
          payload: { requestId: RequestId.make(crypto.randomUUID()), remove: "name", reason: "Impersonation" as never }
        })
        const mine = yield* user.client.names.mine()
        const refused = yield* user.client.public.accountProfile({ params: { handle } }).pipe(Effect.flip)

        assert.strictEqual(mine, null)
        assert.instanceOf(refused, NotFound)
      }))

    it.effect("403: support may only look", () =>
      Effect.gen(function*() {
        const users = yield* TestUsers
        const { user } = yield* named
        const support = yield* users.admin("support")

        const refused = yield* support.client.admin.moderateName({
          params: { id: user.id },
          payload: { requestId: RequestId.make(crypto.randomUUID()), remove: "bio", reason: "Looking" as never }
        }).pipe(Effect.flip)

        assert.instanceOf(refused, Forbidden)
      }))
  })

  describe("GET /share/u/:handle", () => {
    it.effect("a public profile: its name, bio and card for link previews, sending people to the app", () =>
      Effect.gen(function*() {
        const { handle, user } = yield* named
        yield* user.client.names.setProfile(settings("Long-term, mostly chips."))

        const page = yield* HttpClient.get(`/share/u/${handle}`).pipe(Effect.flatMap((response) => response.text))

        assert.include(page, `<meta property="og:title" content="${handle}.bchip.eth on bluechip">`)
        assert.include(page, `<meta property="og:description" content="Long-term, mostly chips.">`)
        assert.include(page, `/og/u/${handle}.png`)
        assert.match(page, new RegExp(`http-equiv="refresh" content="0; url=[^"]*/u/${handle}"`))
      }))

    it.effect("a profile that isn't public: bluechip's own preview, nothing of the account", () =>
      Effect.gen(function*() {
        const { handle, user } = yield* named

        const page = yield* HttpClient.get(`/share/u/${handle}`).pipe(Effect.flatMap((response) => response.text))

        assert.include(page, `<meta property="og:title" content="bluechip">`)
        assert.notInclude(page, accountArtSeed(user.account))
      }))
  })

  describe("GET /og/u/:handle.png", () => {
    it.effect("a public profile: its card, a PNG", () =>
      Effect.gen(function*() {
        const { handle, user } = yield* named
        yield* user.client.names.setProfile(settings("Long-term, mostly chips."))

        const response = yield* HttpClient.get(`/og/u/${handle}.png`)

        assert.deepStrictEqual([response.status, response.headers["content-type"]], [200, "image/png"])
      }))

    it.effect("a profile that isn't public: 404", () =>
      Effect.gen(function*() {
        const { handle } = yield* named

        const response = yield* HttpClient.get(`/og/u/${handle}.png`)

        assert.strictEqual(response.status, 404)
      }))
  })

  describe("GET /art/ens/:name", () => {
    it.effect("a bluechip name: its butterfly, the PNG its avatar record names", () =>
      Effect.gen(function*() {
        const { handle } = yield* named

        // The test client follows the redirect to the art route on the same server.
        const response = yield* HttpClient.get(`/art/ens/${handle}.bchip.eth`)

        assert.deepStrictEqual([response.status, response.headers["content-type"]], [200, "image/png"])
      }))

    it.effect("a bluechip name nobody has: 404", () =>
      Effect.gen(function*() {
        const response = yield* HttpClient.get(`/art/ens/nobody${crypto.randomUUID().slice(0, 8)}.bchip.eth`)

        assert.strictEqual(response.status, 404)
      }))

    it.effect("not a name: 404", () =>
      Effect.gen(function*() {
        const response = yield* HttpClient.get("/art/ens/a b")

        assert.strictEqual(response.status, 404)
      }))
  })
})
