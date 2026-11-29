/**
 * Who pays your trades' gas: read and change your gas setting.
 *
 * @since 0.0.0
 */
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as Schema from "effect/Schema"
import { Authentication } from "../Auth.ts"
import { Forbidden } from "../Errors.ts"
import { GasMode } from "../gas/Gas.ts"
import { GasSetting } from "../gas/GasSetting.ts"
import { RequestId } from "../Ids.ts"

/**
 * @stability unstable
 * @category groups
 * @since 0.0.0
 */
export class GasApi extends HttpApiGroup.make("gas").add(
  HttpApiEndpoint.get("setting", "/gas", {
    success: GasSetting
  }),
  HttpApiEndpoint.put("change", "/gas", {
    payload: Schema.Struct({ requestId: RequestId, mode: GasMode }),
    success: GasSetting,
    /** `Forbidden`: a mode your plan doesn't offer (`gas.modes`). */
    error: Forbidden
  })
).middleware(Authentication) {}
