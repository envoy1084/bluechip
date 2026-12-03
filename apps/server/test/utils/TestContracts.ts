// A deployment whose contracts a test releases, for moving agents between versions on the devnet. `v1` is the devnet's
// own (Base's); `v2` runs a copy of v1's guard at another address, as a new, immutable guard would be: the same code
// with empty ledgers. `release` makes a version current, as shipping a server with it would.
import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import { currentContracts, type Deployment, type SessionContracts, sessionContracts } from "@bluechip/chain/Deployment"
import { localDeployment } from "@bluechip/chain/deployments/Base"
import { Devnet } from "@bluechip/devnet/Devnet"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

const V2_GUARD = "0xb1c0000000000000000000000000000000000002"

export class TestContracts extends Context.Service<TestContracts, {
  /** Makes `version` the deployment's current one: new sessions compile against it. */
  readonly release: (version: "v1" | "v2") => Effect.Effect<void>
  /** What a session locked on each version runs. */
  readonly sessions: { readonly v1: SessionContracts; readonly v2: SessionContracts }
}>()("@bluechip/server/test/TestContracts") {
  static readonly layer = Layer.effectContext(
    Effect.gen(function*() {
      const { anvil } = yield* Devnet
      const v1 = currentContracts(localDeployment)
      const code = yield* anvil.use("eth_getCode", (client) => client.getCode({ address: v1.tradeGuard }))
      yield* anvil.setCode(V2_GUARD, code!)

      let current: "v1" | "v2" = "v1"
      const deployment: Deployment = {
        ...localDeployment,
        contracts: {
          get current() {
            return current
          },
          versions: { v1, v2: { ...v1, tradeGuard: V2_GUARD } }
        }
      }
      const release = (version: "v1" | "v2") =>
        Effect.sync(() => {
          current = version
        })

      const sessions = {
        v1: sessionContracts(localDeployment),
        v2: { ...sessionContracts(localDeployment), version: "v2", tradeGuard: V2_GUARD }
      } as const

      return Context.make(ChainDeployment, deployment).pipe(
        Context.add(TestContracts, TestContracts.of({ release, sessions }))
      )
    }).pipe(Effect.orDie)
  )
}
