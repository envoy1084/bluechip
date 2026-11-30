import { AREAS, DomainEvent } from "@bluechip/domain/events/Catalog"
import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as Schema from "effect/Schema"

const types = Object.values(AREAS).flatMap((area) => Object.keys(area))

describe("the event catalog", () => {
  it("names each type once, across every area", () => {
    assert.strictEqual(new Set(types).size, types.length)
  })

  it.effect.each(types)("%s survives JSON, as the event log stores it", (type) =>
    Effect.gen(function*() {
      const codec = Schema.toCodecJson(DomainEvent)
      const events = yield* Arbitrary.sampleEffect(
        Arbitrary.schema(DomainEvent.cases[type as keyof typeof DomainEvent.cases]),
        {
          size: 20
        }
      )

      // Compared as JSON: JSON has no -0, which the samples hold now and then.
      for (const event of events) {
        const stored = JSON.parse(JSON.stringify(Schema.encodeSync(codec)(event as DomainEvent)))
        assert.deepStrictEqual(Schema.encodeSync(codec)(Schema.decodeUnknownSync(codec)(stored)), stored)
      }
    }))
})
