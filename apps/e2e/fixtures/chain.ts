// The devnet's controls, for what a test can't arrange through the app: an account's ETH, the base fee.
import { Anvil } from "@bluechip/devnet/Anvil"
import { BASE_FEE_WEI } from "@bluechip/devnet/Fees"
import * as Effect from "effect/Effect"
import { urls } from "../stack/Stack.ts"

export class Chain {
  readonly anvil = Anvil.make(urls.anvil)

  /** Sets an account's ETH (wei): zero leaves an agent nothing to pay gas with. */
  async setEth(account: `0x${string}`, wei: bigint) {
    await Effect.runPromise(this.anvil.setBalance(account, wei))
  }

  /** Sets the next blocks' base fee (wei), and mines one so reads see it; `resetBaseFee` puts back Base's. */
  async setBaseFee(wei: bigint) {
    await Effect.runPromise(Effect.andThen(
      this.anvil.request("anvil_setNextBlockBaseFeePerGas", [`0x${wei.toString(16)}`]),
      this.anvil.mine()
    ))
  }

  async resetBaseFee() {
    await this.setBaseFee(BASE_FEE_WEI)
  }
}
