import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Option from "effect/Option"
import { ObjectStorage } from "../../../../src/platform/storage/ObjectStorage.ts"
import { TestObjectStorage } from "../../../utils/TestStores.ts"

const csv = { body: new TextEncoder().encode("symbol,shares\nNVDA,3\n"), contentType: "text/csv" }

layer(TestObjectStorage)("ObjectStorage.layerS3", (it) => {
  describe("get", () => {
    it.effect("what was put, with its media type", () =>
      Effect.gen(function*() {
        const storage = yield* ObjectStorage
        const key = `exports/${crypto.randomUUID()}.csv`
        yield* storage.put(key, csv)

        const object = yield* storage.get(key)

        assert.deepStrictEqual(object, Option.some(csv))
      }))

    it.effect("none for a key with nothing at it", () =>
      Effect.gen(function*() {
        const storage = yield* ObjectStorage

        assert.deepStrictEqual(yield* storage.get(`exports/${crypto.randomUUID()}.csv`), Option.none())
      }))
  })

  describe("delete", () => {
    it.effect("removes the object", () =>
      Effect.gen(function*() {
        const storage = yield* ObjectStorage
        const key = `exports/${crypto.randomUUID()}.csv`
        yield* storage.put(key, csv)

        yield* storage.delete(key)

        assert.deepStrictEqual(yield* storage.get(key), Option.none())
      }))

    it.effect("succeeds for a key with nothing at it", () =>
      Effect.gen(function*() {
        const storage = yield* ObjectStorage

        yield* storage.delete(`exports/${crypto.randomUUID()}.csv`)
      }))
  })

  describe("signedUrl", () => {
    it.effect("downloads the object without credentials", () =>
      Effect.gen(function*() {
        const storage = yield* ObjectStorage
        const key = `exports/${crypto.randomUUID()}.csv`
        yield* storage.put(key, csv)

        const url = yield* storage.signedUrl(key, 60)
        const downloaded = yield* Effect.promise(() => fetch(url).then((response) => response.text()))

        assert.strictEqual(downloaded, "symbol,shares\nNVDA,3\n")
      }))
  })
})
