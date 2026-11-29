import { DomainEvent } from "@bluechip/domain/events/Catalog"
import type { Address } from "@bluechip/domain/Ids"
import { assert, describe, layer } from "@effect/vitest"
import { eq } from "drizzle-orm"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as TestClock from "effect/testing/TestClock"
import { reconcileConsumer } from "../../../../src/modules/ledger/ReconcileOnEvents.ts"
import { reconciliationDue } from "../../../../src/modules/ledger/tables.ts"
import { Database } from "../../../../src/platform/db/Database.ts"
import { EventConsumers } from "../../../../src/platform/eventlog/EventConsumers.ts"
import { EventLog } from "../../../../src/platform/eventlog/EventLog.ts"
import { TestAccounts } from "../../../utils/TestAccounts.ts"
import { TestEventLog } from "../../../utils/TestEventLog.ts"

const seen = DomainEvent.cases.TransferSeen.make({
  asset: "USDC",
  direction: "in",
  counterparty: "0x3304E22DDaa22bCdC5fCa2269b418046aE7b566A" as Address,
  amount: 5_000_000n,
  txHash: `0x${"7a".repeat(32)}`,
  blockNumber: 100n,
  logIndex: 3
})

layer(TestAccounts.layer.pipe(Layer.provideMerge(TestEventLog)))("reconcileConsumer", (it) => {
  describe("handle", () => {
    it.effect("a transfer seen: the account due a minute later", () =>
      Effect.gen(function*() {
        const { address, userId } = yield* (yield* TestAccounts).make()
        yield* (yield* EventLog).write(seen, { userId, account: address as Address })

        yield* (yield* EventConsumers).drain(reconcileConsumer)
        const due = yield* (yield* Database).select().from(reconciliationDue)
          .where(eq(reconciliationDue.userId, userId as `user_${string}`))

        assert.deepStrictEqual(due.map((row) => DateTime.formatIso(row.dueAt)), ["1970-01-01T00:01:00.000Z"])
      }))

    it.effect("a second fact before the check: still due at the first one's time", () =>
      Effect.gen(function*() {
        const { address, userId } = yield* (yield* TestAccounts).make()
        const events = yield* EventLog
        const consumers = yield* EventConsumers
        yield* events.write(seen, { userId, account: address as Address })
        yield* consumers.drain(reconcileConsumer)

        yield* TestClock.adjust("30 seconds")
        yield* events.write(seen, { userId, account: address as Address })
        yield* consumers.drain(reconcileConsumer)
        const due = yield* (yield* Database).select().from(reconciliationDue)
          .where(eq(reconciliationDue.userId, userId as `user_${string}`))

        assert.deepStrictEqual(due.map((row) => DateTime.formatIso(row.dueAt)), ["1970-01-01T00:01:00.000Z"])
      }))
  })
})
