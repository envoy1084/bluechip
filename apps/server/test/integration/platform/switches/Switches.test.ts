import { AdminId } from "@bluechip/domain/Ids"
import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { typeid } from "typeid-js"
import { Switches } from "../../../../src/platform/switches/Switches.ts"
import { TestDatabase, TestValkey } from "../../../utils/TestStores.ts"

const admin = AdminId.make(typeid("admin").toString())

// Switches are global: only this file turns them, and each test turns its switch back on.
layer(Switches.layer.pipe(Layer.provide([TestDatabase, TestValkey()])))("Switches", (it) => {
  describe("require", () => {
    it.effect("passes while the switch is on", () =>
      Effect.gen(function*() {
        const switches = yield* Switches

        yield* switches.require("assistant")
      }))

    it.effect("refuses with Paused and the reason once it's off", () =>
      Effect.gen(function*() {
        const switches = yield* Switches
        yield* switches.set("automations", { on: false, reason: "Back at 14:00 UTC." }, admin)

        const refused = yield* Effect.flip(switches.require("automations"))
        yield* switches.set("automations", { on: true, reason: null }, admin)

        assert.deepStrictEqual(
          { _tag: refused._tag, switch: refused.switch, stocks: refused.stocks, reason: refused.reason },
          { _tag: "Paused", switch: "automations", stocks: [], reason: "Back at 14:00 UTC." }
        )
      }))

    it.effect("trading off for one stock refuses that stock's trades and lets others through", () =>
      Effect.gen(function*() {
        const switches = yield* Switches
        yield* switches.set("trading", { on: false, stocks: ["NVDA"], reason: "Halted." }, admin)

        const nvda = yield* Effect.flip(switches.require("trading", ["NVDA"]))
        const aapl = yield* Effect.exit(switches.require("trading", ["AAPL"]))
        yield* switches.set("trading", { on: true, reason: null }, admin)

        assert.deepStrictEqual([nvda._tag, aapl._tag], ["Paused", "Success"])
      }))

    it.effect("a switch turned back on passes again", () =>
      Effect.gen(function*() {
        const switches = yield* Switches
        yield* switches.set("telegram", { on: false, reason: "Bot maintenance." }, admin)

        yield* switches.set("telegram", { on: true, reason: null }, admin)

        yield* switches.require("telegram")
      }))
  })

  describe("all", () => {
    it.effect("an off switch with its reason and who turned it off", () =>
      Effect.gen(function*() {
        const switches = yield* Switches
        yield* switches.set("sponsorship", { on: false, reason: "Gas budget spent." }, admin)

        const sponsorship = (yield* switches.all).find((candidate) => candidate.name === "sponsorship")!
        yield* switches.set("sponsorship", { on: true, reason: null }, admin)

        assert.deepStrictEqual(
          [sponsorship.on, sponsorship.reason, sponsorship.changedBy],
          [false, "Gas budget spent.", admin]
        )
      }))
  })
})
