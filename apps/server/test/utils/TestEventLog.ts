// The event log and its consumers on the test database (through PgBouncer) and Valkey's test database, and the audit
// log with a salt of its own.
import * as ConfigProvider from "effect/ConfigProvider"
import * as Layer from "effect/Layer"
import { AuditLog } from "../../src/modules/audit/AuditLog.ts"
import { EventConsumers } from "../../src/platform/eventlog/EventConsumers.ts"
import { EventLog } from "../../src/platform/eventlog/EventLog.ts"
import { TestDatabase, TestValkey } from "./TestStores.ts"

/** `EventLog` and `EventConsumers`, with the database and Valkey they're on. */
export const TestEventLog = Layer.mergeAll(EventLog.layer, EventConsumers.layer).pipe(
  Layer.provideMerge(Layer.mergeAll(TestDatabase, TestValkey()))
)

/** `AuditLog`, on the same database. */
export const TestAuditLog = AuditLog.layer.pipe(
  Layer.provide(ConfigProvider.layer(ConfigProvider.fromEnvRecord({ AUDIT_IP_SALT: "test-salt" })))
)
