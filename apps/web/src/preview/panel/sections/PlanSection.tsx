// The panel's Plan tab: the plan paid for and its payments (`BillingGroup`), use up any of the plan's limits, exports in
// any state (`ExportsGroup`), spend the month's sponsored gas, choose the gas setting, flip
// bluechip's switches (trading for everyone or one stock, sponsored gas, automations) and make the bundler stop
// answering. Agents' next trades and automations' next runs follow what it sets; trades waiting for cash or Base are in
// the Money tab's trade outcomes.
import type { GasMode } from "@bluechip/domain/gas/Gas"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import { type Meter, METERS } from "@bluechip/domain/plans/Meters"
import type { SwitchName } from "@bluechip/domain/plans/Switches"
import { useState } from "react"
import { LISTINGS } from "../../world/market/prices.ts"
import { limitOf, meterUsed } from "../../world/usage.ts"
import { freshPeriod, setBundler, setGasMode, setSwitch, spendLimit } from "../actions/plan.ts"
import { Act, Group, Pick, Row, Segmented, usePreview } from "../controls.tsx"
import { BillingGroup } from "./BillingGroup.tsx"
import { ExportsGroup } from "./ExportsGroup.tsx"

const METER_LABELS: Readonly<Record<Meter, string>> = {
  "gas.sponsoredUsd": "Sponsored gas",
  "gas.usdcUsd": "Gas from your cash",
  "automations.runs": "Automation runs today",
  "intents.agent": "Agent trades today",
  "sessions.installs": "Agent locks this month",
  "assistant.usd": "Assistant spending today",
  "assistant.usdMonth": "Assistant spending this month",
  exports: "Exports this month"
}

const REASONS: Readonly<Record<SwitchName, string>> = {
  trading: "Prices are late from our data provider.",
  sponsorship: "Sponsored gas is paused while we top it up.",
  automations: "Automations are paused while we fix a delay.",
  assistant: "The assistant is resting for a few minutes.",
  telegram: "Telegram is having trouble reaching us."
}

const SWITCH_LABELS: Readonly<Record<SwitchName, string>> = {
  trading: "Trading",
  sponsorship: "Sponsored gas",
  automations: "Automations",
  assistant: "Assistant",
  telegram: "Telegram"
}

const limited = (Object.keys(METERS) as ReadonlyArray<Meter>).filter((meter) => METERS[meter].limit !== null)

export function PlanSection() {
  const store = usePreview()
  const { plan } = store.world
  const [stock, setStock] = useState<StockSymbol | "all">("all")
  // Periods last a day or a month: the panel's opening time places the meters.
  const [now] = useState(Date.now)

  const usage = (meter: Meter) => {
    const key = METERS[meter].limit!
    const used = meterUsed(store.world, meter, now)
    return `${Math.round(used * 100) / 100} of ${limitOf(store.world, key, now) ?? "no limit"}`
  }

  return (
    <>
      <BillingGroup />
      <Group title="Limits" hint="Use one up: the next thing it counts is refused, and its notice shows.">
        <div className="grid gap-1.5">
          {limited.map((meter) => (
            <div key={meter} className="flex items-center justify-between gap-2 text-[12.5px]">
              <span className="min-w-0 truncate">
                {METER_LABELS[meter]} <span className="text-g-500">{usage(meter)}</span>
              </span>
              <span className="flex shrink-0 gap-1.5">
                <Act onClick={() => store.act(spendLimit(meter))}>Use up</Act>
                <Act onClick={() => store.act(freshPeriod(meter))}>Fresh</Act>
              </span>
            </div>
          ))}
        </div>
      </Group>

      <ExportsGroup />

      <Group title="Gas" hint="Who pays agents' trades: sponsored gas first, only your cash, or only sponsored.">
        <Row label="Gas setting">
          <Segmented<GasMode>
            value={plan.gasMode}
            options={[
              { value: "sponsoredFirst", label: "Sponsored first" },
              { value: "usdcOnly", label: "Your cash" },
              { value: "sponsoredOnly", label: "Sponsored only" }
            ]}
            onChange={(mode) => store.act(setGasMode(mode))}
          />
        </Row>
        <div className="flex flex-wrap gap-2">
          <Act onClick={() => store.act(spendLimit("gas.sponsoredUsd"))}>Spend the sponsored gas</Act>
          <Act onClick={() => store.act(freshPeriod("gas.sponsoredUsd"))}>A fresh month</Act>
        </div>
      </Group>

      <Group title="Switches" hint="What bluechip has switched off for everyone: a banner on every page.">
        <Row label="Trading off for">
          <Pick<StockSymbol | "all">
            label="Stock"
            value={stock}
            options={[
              { value: "all", label: "Every stock" },
              ...LISTINGS.map((listing) => ({ value: listing.symbol, label: listing.name }))
            ]}
            onChange={setStock}
          />
        </Row>
        <div className="grid gap-1.5">
          {plan.switches.map((each) => (
            <div key={each.name} className="flex items-center justify-between gap-2 text-[12.5px]">
              <span className="min-w-0 truncate">
                {SWITCH_LABELS[each.name]}{" "}
                <span className="text-g-500">
                  {each.on ? "on" : each.stocks.length === 0 ? "off" : `off for ${each.stocks.join(", ")}`}
                </span>
              </span>
              <span className="shrink-0">
                {each.on ?
                  (
                    <Act
                      tone="danger"
                      onClick={() =>
                        store.act(
                          setSwitch(
                            each.name,
                            false,
                            each.name === "trading" && stock !== "all" ? stock : "",
                            REASONS[each.name]
                          )
                        )}
                    >
                      Switch off
                    </Act>
                  ) :
                  (
                    <Act onClick={() => store.act(setSwitch(each.name, true, "", ""))}>Switch on</Act>
                  )}
              </span>
            </div>
          ))}
        </div>
      </Group>

      <Group title="Bundler" hint="Not answering: agents' trades wait for Base, and the banner says so.">
        <Segmented<"healthy" | "down">
          value={plan.bundlerHealthy ? "healthy" : "down"}
          options={[{ value: "healthy", label: "Answering" }, { value: "down", label: "Not answering" }]}
          onChange={(health) => store.act(setBundler(health === "healthy"))}
        />
      </Group>
    </>
  )
}
