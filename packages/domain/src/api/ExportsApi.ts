/**
 * Exports of your history: ask for one, then follow it until its file is ready.
 *
 * @since 0.0.0
 */
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as Schema from "effect/Schema"
import { Authentication } from "../Auth.ts"
import { LimitReached, NotFound } from "../Errors.ts"
import { Export, ExportFormat, ExportKind } from "../exports/Export.ts"
import { ExportId, RequestId } from "../Ids.ts"

/**
 * @stability unstable
 * @category groups
 * @since 0.0.0
 */
export class ExportsApi extends HttpApiGroup.make("exports").add(
  HttpApiEndpoint.post("create", "/exports", {
    payload: Schema.Struct({
      requestId: RequestId,
      kind: ExportKind,
      format: ExportFormat,
      taxYear: Schema.NullOr(Schema.Int)
    }),
    success: Export,
    /** `LimitReached`: the month's exports (`exports.perMonth`). */
    error: LimitReached
  }),
  HttpApiEndpoint.get("list", "/exports", {
    success: Schema.Array(Export)
  }),
  HttpApiEndpoint.get("export", "/exports/:id", {
    params: { id: ExportId },
    success: Export,
    error: NotFound
  })
).middleware(Authentication) {}
