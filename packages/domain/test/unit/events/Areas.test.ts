import { areasOf } from "@bluechip/domain/events/Areas"
import { assert, describe, it } from "@effect/vitest"

describe("areasOf", () => {
  it.each(
    [
      { name: "no events", events: [], expected: [] },
      { name: "an intent created", events: ["IntentCreated"], expected: ["intents"] },
      {
        name: "an intent settled: its intent and the portfolio",
        events: ["IntentSettled"],
        expected: ["portfolio", "intents"]
      },
      { name: "a reservation, shown only in its intent", events: ["ReservationHeld"], expected: [] },
      { name: "a deposit", events: ["DepositReceived"], expected: ["portfolio"] },
      { name: "an agent paused", events: ["AgentPaused"], expected: ["agents"] },
      { name: "a recovery requested", events: ["RecoveryRequested"], expected: ["account"] },
      { name: "an automation ran", events: ["AutomationRan"], expected: ["automations"] },
      { name: "a limit reached", events: ["LimitReached"], expected: ["plan"] },
      { name: "a switch, everyone's", events: ["SwitchChanged"], expected: [] },
      { name: "gas paid", events: ["GasPaid"], expected: ["portfolio"] },
      { name: "a transfer seen", events: ["TransferSeen"], expected: ["portfolio"] },
      { name: "an operation included", events: ["UserOperationIncluded"], expected: ["intents"] },
      { name: "a recovery onchain", events: ["RecoveryOnchain"], expected: ["account"] },
      { name: "a chain fact reverted, money safely", events: ["ChainFactReverted"], expected: ["portfolio"] },
      {
        name: "several, each area once, in the catalog's order",
        events: ["AgentPaused", "DepositReceived", "IntentSettled", "AgentLocked"],
        expected: ["portfolio", "intents", "agents"]
      }
    ] as const
  )("$name", ({ events, expected }) => {
    assert.deepStrictEqual(areasOf(events.map((_tag) => ({ _tag }))), expected)
  })
})
