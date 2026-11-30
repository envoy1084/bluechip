// Your gas setting as the settings page shows it: the modes your plan allows, this month's sponsored budget, when it
// starts again, and why a change didn't go through.
import { Forbidden } from "@bluechip/domain/Errors"
import type { GasMode } from "@bluechip/domain/gas/Gas"
import type { GasSetting } from "@bluechip/domain/gas/GasSetting"
import { formatDate } from "@bluechip/ui/lib/format"
import * as DateTime from "effect/DateTime"

/** `GasModePicker`'s props for a setting: the allowed modes, the month's budget, its reset day in the viewer's zone. */
export const gasPicker = (setting: GasSetting, timeZone: string): {
  readonly allowed: ReadonlyArray<GasMode>
  readonly budget: { readonly used: number; readonly limit: number }
  readonly resetsAt: string
} => ({
  allowed: setting.modes,
  budget: { used: setting.sponsored.usedUsd, limit: setting.sponsored.limitUsd },
  resetsAt: formatDate(DateTime.toDateUtc(setting.sponsored.resetsAt), { timeZone, time: false })
})

/** Why a change of gas setting didn't go through. */
export const gasChangeProblem = (error: unknown): string =>
  error instanceof Forbidden ?
    "Your plan doesn't include that gas setting. Nothing changed." :
    "We couldn't change your gas setting. Nothing changed, so try again."
