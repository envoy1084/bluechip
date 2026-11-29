/**
 * Exports of your history: trades with their costs, deposits and withdrawals, realised profit by tax year, or the
 * audit log, as CSV or JSON. A job builds each from the ledger and the event log, and keeps the file for 7 days.
 *
 * @since 0.0.0
 */
import * as Schema from "effect/Schema"
import { ExportId } from "../Ids.ts"

/**
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const ExportKind = Schema.Literals(["trades", "transfers", "realisedPnl", "audit"])

/**
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const ExportFormat = Schema.Literals(["csv", "json"])

/**
 * Where an export is: being built, ready to download (until `expiresAt`), or failed.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const ExportStatus = Schema.Literals(["building", "ready", "failed"])

/**
 * How long a built export can be downloaded: 7 days.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const EXPORT_DAYS = 7

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export class Export extends Schema.Class<Export>("@bluechip/domain/exports/Export/Export")({
  id: ExportId,
  kind: ExportKind,
  format: ExportFormat,
  /** For realised profit: the tax year (calendar, UTC). */
  taxYear: Schema.NullOr(Schema.Int),
  status: ExportStatus,
  /** A signed link to the file while it's ready. */
  url: Schema.NullOr(Schema.String),
  expiresAt: Schema.NullOr(Schema.DateTimeUtc),
  createdAt: Schema.DateTimeUtc
}) {}
