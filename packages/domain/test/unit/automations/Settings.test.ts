import { DEFAULT_SETTINGS, gate, waitsForMarket } from "@bluechip/domain/automations/Settings"
import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"

describe("waitsForMarket", () => {
  it.each([
    { name: "a price trigger, closed: waits", marketHoursOnly: null, marketHours: true, open: false, expected: true },
    { name: "a price trigger, open: goes on", marketHoursOnly: null, marketHours: true, open: true, expected: false },
    { name: "a schedule, closed: goes on", marketHoursOnly: null, marketHours: false, open: false, expected: false },
    {
      name: "a schedule set to market hours, closed: waits",
      marketHoursOnly: true,
      marketHours: false,
      open: false,
      expected: true
    },
    {
      name: "a price trigger set to any hours, closed: goes on",
      marketHoursOnly: false,
      marketHours: true,
      open: false,
      expected: false
    }
  ])("$name", ({ expected, marketHours, marketHoursOnly, open }) => {
    assert.strictEqual(waitsForMarket({ marketHoursOnly }, { marketHours, marketOpen: open }), expected)
  })
})

describe("gate", () => {
  it.each([
    { name: "fired a day ago to the second: goes on", now: "2026-12-02T10:00:00Z", jitter: 0, expected: null },
    { name: "a day less a second, no jitter: cooldown", now: "2026-12-02T09:59:59Z", jitter: 0, expected: "cooldown" },
    { name: "a day less 90 seconds, 120 of jitter: goes on", now: "2026-12-02T09:58:30Z", jitter: 120, expected: null },
    {
      name: "a day less 121 seconds, 120 of jitter: cooldown",
      now: "2026-12-02T09:57:59Z",
      jitter: 120,
      expected: "cooldown"
    }
  ])("a day's cooldown, $name", ({ expected, jitter, now }) => {
    const skipped = gate({ ...DEFAULT_SETTINGS, cooldownMinutes: 24 * 60 }, {
      active: true,
      fires: 1,
      lastFiredAt: DateTime.makeUnsafe("2026-12-01T10:00:00Z"),
      now: DateTime.makeUnsafe(now),
      marketOpen: true,
      marketHours: false,
      jitterSeconds: jitter
    })

    assert.strictEqual(skipped, expected)
  })

  it.each([
    { name: "a minute's cooldown, the plan's hour, 30 minutes on: cooldown", least: 60, expected: "cooldown" },
    { name: "a minute's cooldown, no plan floor, 30 minutes on: goes on", least: undefined, expected: null },
    { name: "a minute's cooldown, the plan's 5 minutes, 30 minutes on: goes on", least: 5, expected: null }
  ])("$name", ({ expected, least }) => {
    const skipped = gate({ ...DEFAULT_SETTINGS, cooldownMinutes: 1 }, {
      active: true,
      fires: 1,
      lastFiredAt: DateTime.makeUnsafe("2026-12-01T10:00:00Z"),
      now: DateTime.makeUnsafe("2026-12-01T10:30:00Z"),
      marketOpen: true,
      marketHours: false,
      leastCooldownMinutes: least
    })

    assert.strictEqual(skipped, expected)
  })

  it("no cooldown and a jitter: goes on at once", () => {
    const skipped = gate({ ...DEFAULT_SETTINGS, cooldownMinutes: 0 }, {
      active: true,
      fires: 1,
      lastFiredAt: DateTime.makeUnsafe("2026-12-01T10:00:00Z"),
      now: DateTime.makeUnsafe("2026-12-01T10:00:00Z"),
      marketOpen: true,
      marketHours: false,
      jitterSeconds: 120
    })

    assert.strictEqual(skipped, null)
  })

  it("a price trigger outside the session: marketClosed", () => {
    const skipped = gate(DEFAULT_SETTINGS, {
      active: true,
      fires: 0,
      lastFiredAt: null,
      now: DateTime.makeUnsafe("2026-12-01T22:00:00Z"),
      marketOpen: false,
      marketHours: true
    })

    assert.strictEqual(skipped, "marketClosed")
  })
})
