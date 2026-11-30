import { index, pgTable, text, uuid } from "drizzle-orm/pg-core"
import { dateTimeUtc, typeId } from "../../platform/db/columns.ts"

/**
 * The activity timeline, projected from the event log (`ActivityProjection`): one row per event that shows, pointing at
 * what it shows. A projection: emptied and replayed from `events` whenever it's rebuilt.
 */
export const activityItems = pgTable("activity_items", {
  eventId: uuid("event_id").primaryKey(),
  userId: typeId("user")("user_id").notNull(),
  kind: text("kind", { enum: ["trade", "withdrawal"] }).notNull(),
  /** The trade's or the transfer's id. */
  refId: text("ref_id").notNull(),
  at: dateTimeUtc("at").notNull()
}, (table) => [index("activity_items_user_at_idx").on(table.userId, table.at)])
