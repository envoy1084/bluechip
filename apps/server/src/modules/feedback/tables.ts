import { Surface } from "@bluechip/domain/assistant/Conversation"
import {
  FeedbackAbout,
  FeedbackKind,
  FeedbackRating,
  FeedbackSource,
  FeedbackStatus
} from "@bluechip/domain/feedback/Feedback"
import { index, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core"
import * as Schema from "effect/Schema"
import { dateTimeUtc, jsonbSchema, typeId } from "../../platform/db/columns.ts"
import { users } from "../accounts/tables.ts"

/**
 * Feedback from users, the assistant and bluechip itself. `dedupeKey` makes a repeat the same row: a user's request
 * id, or bluechip's own report of one failure an hour.
 */
export const feedback = pgTable("feedback", {
  id: typeId("feedback")("id").primaryKey(),
  userId: typeId("user")("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  source: text("source", { enum: FeedbackSource.literals }).notNull(),
  kind: text("kind", { enum: FeedbackKind.literals }).notNull(),
  rating: text("rating", { enum: FeedbackRating.literals }),
  text: text("text"),
  expected: text("expected"),
  about: jsonbSchema(FeedbackAbout)("about").notNull(),
  surface: text("surface", { enum: Surface.literals }),
  path: text("path"),
  context: jsonbSchema(Schema.Record(Schema.String, Schema.String))("context").notNull(),
  status: text("status", { enum: FeedbackStatus.literals }).notNull(),
  dedupeKey: text("dedupe_key").notNull(),
  createdAt: dateTimeUtc("created_at").notNull()
}, (table) => [
  uniqueIndex("feedback_dedupe_key_idx").on(table.dedupeKey),
  index("feedback_user_created_at_idx").on(table.userId, table.createdAt),
  index("feedback_status_created_at_idx").on(table.status, table.createdAt)
])
