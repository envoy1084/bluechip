// The preview world's plan slice: the plan paid for (`billing.ts`), the overrides support set, what the meters counted beyond the world's
// own records (the gas of operations other than trades, the assistant, agent locks), the gas setting, the exports,
// what bluechip has switched off and whether the bundler answers. The plan page, the gas setting, the admin console
// and the system status all read it, and trading checks it (`usage.ts` counts the meters).
import { Export } from "@bluechip/domain/exports/Export"
import type { GasMode } from "@bluechip/domain/gas/Gas"
import type { AdminId, ExportId, OverrideId } from "@bluechip/domain/Ids"
import type { Meter } from "@bluechip/domain/plans/Meters"
import { Override } from "@bluechip/domain/plans/Plan"
import { Switch, SwitchName } from "@bluechip/domain/plans/Switches"
import * as DateTime from "effect/DateTime"
import { type BillingSlice, makeBilling } from "./billing.ts"
import { type Cast, type ScenarioId, USER_ID } from "./cast.ts"
import { previewId } from "./ids.ts"

const DAY_MS = 86_400_000

/** The admin who set the world's overrides and switches. */
export const ADMIN_ID = previewId("admin", 1) as AdminId

export interface PlanSlice {
  /**
   * What each meter counted this period beyond the world's records: sponsored gas for operations other than trades,
   * the assistant's spending and replies, agent locks; god mode adds to it to use a limit up.
   */
  extra: Record<Meter, number>
  /** Newest first. */
  overrides: Array<Override>
  gasMode: GasMode
  /** Newest first. */
  exports: Array<Export>
  switches: Array<Switch>
  bundlerHealthy: boolean
  /** What the account paid for a plan, and so the plan in force. */
  billing: BillingSlice
}

const NOTHING: Readonly<Record<Meter, number>> = {
  "gas.sponsoredUsd": 0,
  "gas.usdcUsd": 0,
  "automations.runs": 0,
  "intents.agent": 0,
  "sessions.installs": 0,
  "assistant.usd": 0,
  "assistant.turns": 0,
  exports: 0
}

// What each scenario counted outside its trades, runs and exports: a heavy user's owner operations have spent the
// month's sponsored gas, so their trades this month pay in USDC.
const EXTRA: Readonly<Record<ScenarioId, Partial<Record<Meter, number>>>> = {
  newPerson: {},
  starter: { "gas.sponsoredUsd": 0.06, "sessions.installs": 1, "assistant.usd": 0.04, "assistant.turns": 6 },
  typical: { "gas.sponsoredUsd": 0.31, "sessions.installs": 3, "assistant.usd": 0.18, "assistant.turns": 14 },
  heavy: { "gas.sponsoredUsd": 2, "sessions.installs": 6, "assistant.usd": 0.94, "assistant.turns": 61 }
}

const GAS_MODES: Readonly<Record<ScenarioId, GasMode>> = {
  newPerson: "sponsoredFirst",
  starter: "sponsoredFirst",
  typical: "sponsoredFirst",
  heavy: "usdcOnly"
}

/** A file to download, small and plainly a preview's. */
export const exportFileOf = (format: Export["format"]): string =>
  format === "csv" ?
    "data:text/csv;charset=utf-8,preview%2Cnothing%20real%0A" :
    "data:application/json;charset=utf-8,%7B%22preview%22%3Atrue%7D"

// The exports a scenario starts with, newest first.
const startingExports = (scenario: ScenarioId, now: number): Array<Export> => {
  const made = (n: number, daysAgo: number, fields: Pick<Export, "kind" | "format" | "taxYear" | "status">) => {
    const createdAt = DateTime.makeUnsafe(now - daysAgo * DAY_MS)
    return new Export({
      ...fields,
      id: previewId("export", n) as ExportId,
      url: fields.status === "ready" ? exportFileOf(fields.format) : null,
      expiresAt: fields.status === "ready" ? DateTime.add(createdAt, { days: 7 }) : null,
      createdAt
    })
  }
  switch (scenario) {
    case "newPerson":
    case "starter":
      return []
    case "typical":
      return [made(1, 2, { kind: "trades", format: "csv", taxYear: null, status: "ready" })]
    case "heavy":
      return [
        made(4, 0.002, { kind: "trades", format: "json", taxYear: null, status: "building" }),
        made(3, 1, { kind: "realisedPnl", format: "csv", taxYear: 2025, status: "ready" }),
        made(2, 4, { kind: "transfers", format: "csv", taxYear: null, status: "failed" }),
        made(1, 9, { kind: "audit", format: "json", taxYear: null, status: "ready" })
      ]
  }
}

/** Every switch on, as nobody has touched them. */
const switchedOn = (name: SwitchName) =>
  new Switch({ name, on: true, stocks: [], reason: null, changedBy: null, changedAt: null })

// A busy account sees one stock's trading paused for a day.
const startingSwitches = (scenario: ScenarioId, now: number): Array<Switch> =>
  SwitchName.literals.map((name) =>
    scenario === "heavy" && name === "trading" ?
      new Switch({
        name,
        on: false,
        stocks: ["INTC"],
        reason: "Intel's pool is moving to a new contract.",
        changedBy: ADMIN_ID,
        changedAt: DateTime.makeUnsafe(now - 3 * 3_600_000)
      }) :
      switchedOn(name)
  )

export const makePlan = (cast: Cast, now: Date): PlanSlice => {
  const at = now.getTime()
  return {
    extra: { ...NOTHING, ...EXTRA[cast.scenario] },
    overrides: cast.scenario === "heavy" ?
      [
        new Override({
          id: previewId("override", 1) as OverrideId,
          userId: USER_ID,
          key: "agents.max",
          value: 10,
          reason: "Beta tester",
          setBy: ADMIN_ID,
          until: DateTime.makeUnsafe(at + 60 * DAY_MS),
          createdAt: DateTime.makeUnsafe(at - 10 * DAY_MS)
        })
      ] :
      [],
    gasMode: GAS_MODES[cast.scenario],
    exports: startingExports(cast.scenario, at),
    switches: startingSwitches(cast.scenario, at),
    bundlerHealthy: true,
    billing: makeBilling(cast.scenario, now)
  }
}
