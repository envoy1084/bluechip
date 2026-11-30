import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Metric from "effect/Metric"
import { TelemetryGauges } from "../../../../src/modules/telemetry/TelemetryGauges.ts"
import { DeskQueue } from "../../../../src/platform/telemetry/Metrics.ts"
import { TestServer } from "../../../utils/TestServer.ts"

// The server starts its runner and its consumers on the real clock.
layer(TestServer("cluster_gauges"), { excludeTestServices: true, timeout: "60 seconds" })("TelemetryGauges", (it) => {
  describe("sample", () => {
    it.effect("reads the engine's backlog from the engine's own database", () =>
      Effect.gen(function*() {
        const gauges = yield* TelemetryGauges

        yield* gauges.sample

        assert.deepStrictEqual(yield* Metric.value(DeskQueue.metric), { value: 0 })
      }))
  })
})
