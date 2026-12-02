import { assert, describe, layer } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { NewsItems } from "../../../../src/modules/automations/NewsItems.ts"
import { TestDatabase } from "../../../utils/TestStores.ts"

layer(NewsItems.layer.pipe(Layer.provideMerge(TestDatabase)))("NewsItems", (it) => {
  describe("ingest", () => {
    it.effect("a story stored, read again before it was handled: returned again", () =>
      Effect.gen(function*() {
        const news = yield* NewsItems
        const story = {
          source: "test",
          sourceId: crypto.randomUUID(),
          symbols: ["NVDA"],
          headline: "Nvidia ships a chip",
          summary: "",
          url: null,
          publishedAt: DateTime.makeUnsafe("2026-12-01T14:00:00Z")
        }
        const [first] = yield* news.ingest([story])

        const again = yield* news.ingest([story])

        assert.deepStrictEqual(again.map((item) => item.id), [first!.id])
      }))

    it.effect("a story handled, read again: not returned", () =>
      Effect.gen(function*() {
        const news = yield* NewsItems
        const story = {
          source: "test",
          sourceId: crypto.randomUUID(),
          symbols: ["AAPL"],
          headline: "Apple opens a store",
          summary: "",
          url: null,
          publishedAt: DateTime.makeUnsafe("2026-12-01T14:00:00Z")
        }
        const [first] = yield* news.ingest([story])
        yield* news.handled([first!.id])

        const again = yield* news.ingest([story])

        assert.deepStrictEqual(again, [])
      }))
  })
})
