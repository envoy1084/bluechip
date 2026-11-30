/**
 * @since 0.0.0
 */
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as Schema from "effect/Schema"
import { StockSymbol } from "../market/Market.ts"
import { SwitchName } from "../plans/Switches.ts"

/**
 * What the server runs: its release, its contract version, the network it runs against (`local`, `sepolia` for
 * paper money, or `base`; a web app built for another refuses it) and its clock.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export class ServerVersion extends Schema.Class<ServerVersion>("@bluechip/domain/api/SystemApi/ServerVersion")({
  version: Schema.String,
  contract: Schema.Int,
  network: Schema.Literals(["local", "sepolia", "base"]),
  serverTime: Schema.DateTimeUtc
}) {}

/**
 * A part of bluechip switched off, as the app's banners tell it: which (`trading` for some stocks only when `stocks`
 * names them), and why in words.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export class SwitchedOff extends Schema.Class<SwitchedOff>("@bluechip/domain/api/SystemApi/SwitchedOff")({
  name: SwitchName,
  stocks: Schema.Array(StockSymbol),
  reason: Schema.NullOr(Schema.String)
}) {}

/**
 * What the app's banners tell: the parts switched off, and whether the bundler is answering (while it isn't, only
 * safety operations go out).
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export class SystemStatus extends Schema.Class<SystemStatus>("@bluechip/domain/api/SystemApi/SystemStatus")({
  off: Schema.Array(SwitchedOff),
  bundlerHealthy: Schema.Boolean
}) {}

/**
 * `GET /api/version` and `GET /api/system/status`.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.0
 */
export class SystemApi extends HttpApiGroup.make("system").add(
  HttpApiEndpoint.get("version", "/version", { success: ServerVersion }),
  HttpApiEndpoint.get("status", "/system/status", { success: SystemStatus })
) {}
