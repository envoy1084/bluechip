import { DomainEvent } from "@bluechip/domain/events/Catalog"
import type { Address } from "@bluechip/domain/Ids"
import { assert, describe, layer } from "@effect/vitest"
import { inArray } from "drizzle-orm"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { portfolioDue } from "../../../../src/modules/automations/tables.ts"
import { portfolioConsumer } from "../../../../src/modules/automations/watchers/PortfolioTriggers.ts"
import { Database } from "../../../../src/platform/db/Database.ts"
import { EventConsumers } from "../../../../src/platform/eventlog/EventConsumers.ts"
import { EventLog } from "../../../../src/platform/eventlog/EventLog.ts"
import { TestAccounts } from "../../../utils/TestAccounts.ts"
import { TestEventLog } from "../../../utils/TestEventLog.ts"

layer(TestAccounts.layer.pipe(Layer.provideMerge(TestEventLog)))("portfolioConsumer", (it) => {
  describe("handle", () => {
    it.effect("a deposit to one of two accounts: only that one due a portfolio check", () =>
      Effect.gen(function*() {
        const accounts = yield* TestAccounts
        const [paid, other] = [yield* accounts.make(), yield* accounts.make()]
        yield* (yield* EventLog).write(
          DomainEvent.cases.DepositReceived.make({ asset: "USDC", amount: 1_000_000n, txHash: `0x${"9c".repeat(32)}` }),
          { userId: paid.userId, account: paid.address as Address }
        )

        yield* (yield* EventConsumers).drain(portfolioConsumer)
        const due = yield* (yield* Database).select({ userId: portfolioDue.userId }).from(portfolioDue)
          .where(inArray(portfolioDue.userId, [paid.userId, other.userId] as never))

        assert.deepStrictEqual(due.map((row) => row.userId as string), [paid.userId as string])
      }))
  })
})
