// A deployment whose contracts a test releases, for moving agents between versions on the devnet. `v0` is the devnet's
// own (Base's); `v1` runs a copy of v0's guard at another address, as a new, immutable guard would be: the same code
// with empty ledgers. `release` makes a version current, as shipping a server with it would.
import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import { currentContracts, type Deployment, type SessionContracts, sessionContracts } from "@bluechip/chain/Deployment"
import { localDeployment } from "@bluechip/chain/deployments/Base"
import { Devnet } from "@bluechip/devnet/Devnet"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

const V1_GUARD = "0xb1c0000000000000000000000000000000000002"

export class TestContracts extends Context.Service<TestContracts, {
  /** Makes `version` the deployment's current one: new sessions compile against it. */
  readonly release: (version: "v0" | "v1") => Effect.Effect<void>
  /** What a session locked on each version runs. */
  readonly sessions: { readonly v0: SessionContracts; readonly v1: SessionContracts }
}>()("@bluechip/server/test/TestContracts") {
  static readonly layer = Layer.effectContext(
    Effect.gen(function*() {
      const { anvil } = yield* Devnet
      const v0 = currentContracts(localDeployment)
      const code = yield* anvil.use("eth_getCode", (client) => client.getCode({ address: v0.tradeGuard }))
      yield* anvil.setCode(V1_GUARD, code!)

      let current: "v0" | "v1" = "v0"
      const deployment: Deployment = {
        ...localDeployment,
        contracts: {
          get current() {
            return current
          },
          versions: { v0, v1: { ...v0, tradeGuard: V1_GUARD } }
        }
      }
      const release = (version: "v0" | "v1") =>
        Effect.sync(() => {
          current = version
        })

      const sessions = {
        v0: sessionContracts(localDeployment),
        v1: { ...sessionContracts(localDeployment), version: "v1", tradeGuard: V1_GUARD }
      } as const

      return Context.make(ChainDeployment, deployment).pipe(
        Context.add(TestContracts, TestContracts.of({ release, sessions }))
      )
    }).pipe(Effect.orDie)
  )
}
