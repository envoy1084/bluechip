import { Unavailable } from "@bluechip/domain/Errors"
import type { Address } from "@bluechip/domain/Ids"
import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Redacted from "effect/Redacted"
import { NameRecord, NameRegistry } from "../../../../src/modules/names/NameRegistry.ts"
import { TestHttp } from "../../../utils/TestHttp.ts"

const ACCOUNT = "0x00000000000000000000000000000000b1C0FfEE" as Address

layer(
  NameRegistry.layerHttp("mainnet", Redacted.make("test-key")).pipe(Layer.provideMerge(TestHttp.layer))
)("NameRegistry over Namespace's API", (it) => {
  describe("get", () => {
    it.effect("a name Namespace holds: its label, addresses and texts", () =>
      Effect.gen(function*() {
        const http = yield* TestHttp
        yield* http.answer("GET /api/v1/subnames/alice.bchip.eth", 200, {
          label: "alice",
          parentName: "bchip.eth",
          fullName: "alice.bchip.eth",
          addresses: { "60": ACCOUNT, "8453": ACCOUNT },
          texts: { "bluechip.kind": "account" },
          metadata: {},
          owner: ACCOUNT
        })

        const found = yield* (yield* NameRegistry).get("alice")

        assert.deepStrictEqual(
          found,
          Option.some(
            new NameRecord({
              label: "alice",
              addresses: { "60": ACCOUNT, "8453": ACCOUNT },
              texts: { "bluechip.kind": "account" },
              metadata: {},
              owner: ACCOUNT
            })
          )
        )
      }))

    it.effect("404: none", () =>
      Effect.gen(function*() {
        const found = yield* (yield* NameRegistry).get("nobody")

        assert.deepStrictEqual(found, Option.none())
      }))

    it.effect("500: Unavailable", () =>
      Effect.gen(function*() {
        yield* (yield* TestHttp).answer("GET /api/v1/subnames/broken.bchip.eth", 500, { message: "down" })

        const failure = yield* (yield* NameRegistry).get("broken").pipe(Effect.flip)

        assert.deepStrictEqual(failure, new Unavailable({ dependency: "names", retryAfterSeconds: null }))
      }))
  })

  describe("put", () => {
    it.effect("written under bchip.eth with its coins as numbers, its texts as a list and the key", () =>
      Effect.gen(function*() {
        const http = yield* TestHttp
        yield* http.answer("POST /api/v1/subnames", 201, {})

        yield* (yield* NameRegistry).put(
          new NameRecord({
            label: "bob",
            addresses: { "60": ACCOUNT, "8453": ACCOUNT },
            texts: { "bluechip.kind": "account" },
            owner: ACCOUNT
          })
        )
        const sent = (yield* http.requests).find((request) =>
          request.method === "POST" && request.url.pathname === "/api/v1/subnames"
        )

        assert.deepStrictEqual(sent?.body, {
          parentName: "bchip.eth",
          label: "bob",
          addresses: [{ coin: 60, value: ACCOUNT }, { coin: 8453, value: ACCOUNT }],
          texts: [{ key: "bluechip.kind", value: "account" }],
          metadata: [],
          owner: ACCOUNT
        })
      }))
  })

  describe("remove", () => {
    it.effect("deleted with the key", () =>
      Effect.gen(function*() {
        const http = yield* TestHttp
        yield* http.answer("DELETE /api/v1/subnames/dave.bchip.eth", 200, {})

        yield* (yield* NameRegistry).remove("dave")
        const sent = (yield* http.requests).filter((request) => request.method === "DELETE")

        assert.deepStrictEqual(sent.map((request) => request.url.pathname), ["/api/v1/subnames/dave.bchip.eth"])
      }))

    it.effect("404: already gone, nothing to do", () =>
      Effect.gen(function*() {
        const removed = yield* (yield* NameRegistry).remove("nobody").pipe(Effect.result)

        assert.strictEqual(removed._tag, "Success")
      }))
  })

  describe("ownedBy", () => {
    it.effect("the owner's names, from Namespace's search", () =>
      Effect.gen(function*() {
        const http = yield* TestHttp
        yield* http.answer("POST /api/v1/subnames/search", 200, {
          items: [{
            label: "carol",
            addresses: { "60": ACCOUNT },
            texts: { "bluechip.kind": "account" },
            owner: ACCOUNT
          }],
          page: 1,
          size: 100,
          totalItems: 1
        })

        const owned = yield* (yield* NameRegistry).ownedBy(ACCOUNT)

        assert.deepStrictEqual(owned, [
          new NameRecord({
            label: "carol",
            addresses: { "60": ACCOUNT },
            texts: { "bluechip.kind": "account" },
            owner: ACCOUNT
          })
        ])
      }))
  })
})
