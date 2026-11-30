import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import { BluechipApi } from "@bluechip/domain/Api"
import { ServerVersion, SwitchedOff, SystemStatus } from "@bluechip/domain/api/SystemApi"
import { ContractVersion } from "@bluechip/domain/Contract"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { release } from "../../config/Release.ts"
import { Switches } from "../../platform/switches/Switches.ts"
import { Bundlers } from "../sending/Bundlers.ts"

export const SystemHandlers = HttpApiBuilder.group(
  BluechipApi,
  "system",
  Effect.fn(function*(handlers) {
    const { network } = yield* ChainDeployment
    const switches = yield* Switches
    const bundlers = yield* Bundlers

    return handlers.handleAll({
      version: () =>
        Effect.map(
          DateTime.now,
          (serverTime) => new ServerVersion({ version: release, contract: ContractVersion, network, serverTime })
        ),
      status: Effect.fnUntraced(function*() {
        const [all, bundlerHealthy] = yield* Effect.all([switches.all, bundlers.healthy], { concurrency: 2 })
        return new SystemStatus({
          off: all.filter((current) => !current.on).map((current) =>
            new SwitchedOff({ name: current.name, stocks: current.stocks, reason: current.reason })
          ),
          bundlerHealthy
        })
      })
    })
  })
)
