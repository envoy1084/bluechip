/**
 * The aggregators on the bare chain, at Kyber's and 0x's addresses on Base, so an agent's venues are the same
 * everywhere: the devnet's `SlipstreamAggregator` at Kyber's router, paper's `PaperAllowanceHolder` at 0x's
 * `AllowanceHolder`, and the devnet's `SlipstreamSettler` at the Settler the deployment lists. The stand-ins with
 * immutables (the router, the holder) are deployed on the bare chain with Base's addresses, then their runtime code is
 * moved to the address they stand in for.
 *
 * @since 0.0.0
 */
import type { Deployment } from "@bluechip/chain/Deployment"
import * as Effect from "effect/Effect"
import { type Address, concat, encodeAbiParameters, type Hex } from "viem"
import type { Anvil } from "../Anvil.ts"
import { DevnetError } from "../DevnetError.ts"

/**
 * The stand-ins' code: the two devnet contracts' creation code, and the holder's runtime code.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export interface VenueCode {
  readonly aggregator: Hex
  readonly settler: Hex
  readonly allowanceHolder: Hex
}

const moveTo = Effect.fnUntraced(function*(bare: Anvil["Service"], label: string, initCode: Hex, target: Address) {
  const deployed = yield* bare.deploy(`deploying ${label}`, initCode)
  const code = yield* bare.use("eth_getCode", (client) => client.getCode({ address: deployed }))
  if (code === undefined) return yield* new DevnetError({ operation: `deploying ${label}`, cause: "no code" })
  yield* bare.setCode(target, code)
})

/**
 * Installs the stand-ins for the aggregators `deployment` lists.
 *
 * @stability unstable
 * @category capture
 * @since 0.0.0
 */
export const installVenues = Effect.fnUntraced(
  function*(bare: Anvil["Service"], deployment: Deployment, code: VenueCode) {
    const { kyber, zeroEx } = deployment.aggregators
    const router = deployment.exchange.router

    if (kyber !== null) {
      const args = encodeAbiParameters([{ type: "address" }], [router])
      yield* moveTo(bare, "Kyber's stand-in", concat([code.aggregator, args]), kyber.router)
    }
    if (zeroEx !== null) {
      yield* bare.setCode(zeroEx.allowanceHolder, code.allowanceHolder)
      const args = encodeAbiParameters([{ type: "address" }, { type: "address" }], [router, zeroEx.allowanceHolder])
      yield* moveTo(bare, "0x's Settler stand-in", concat([code.settler, args]), zeroEx.settler)
    }
  }
)
