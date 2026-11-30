/**
 * Your gas setting as the settings page shows it: the mode, the modes your plan offers, and this month's sponsored gas
 * used and left.
 *
 * @since 0.0.0
 */
import * as Schema from "effect/Schema"
import { GasMode } from "./Gas.ts"

/**
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export class GasSetting extends Schema.Class<GasSetting>("@bluechip/domain/gas/GasSetting/GasSetting")({
  mode: GasMode,
  modes: Schema.Array(GasMode),
  sponsored: Schema.Struct({ usedUsd: Schema.Number, limitUsd: Schema.Number, resetsAt: Schema.DateTimeUtc })
}) {}
