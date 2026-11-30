// Deploys bluechip's policies to a local Anvil chain (the devnet or a fork of Base) the way they deploy on Base: CREATE2
// through the deterministic deployer, so each lands at the address `contracts build` predicted. Real networks deploy
// with Foundry's scripts (`contracts/script/`), so any other chain is refused.
import type { Anvil } from "@bluechip/devnet/Anvil"
import { DevnetError } from "@bluechip/devnet/DevnetError"
import { Effect } from "effect"
import type { Address, Hex } from "viem"

import { CREATE2_DEPLOYER } from "./artifacts.ts"

/** A contract ready to deploy: its name, CREATE2 salt, init code and the address CREATE2 gives it. */
interface Deployable {
  readonly name: string
  readonly salt: Hex
  readonly initCode: Hex
  readonly address: Address
}

/** Whether a contract's code is at its address: `deployed` by this run, or already `present`. */
export interface Deployment {
  readonly name: string
  readonly address: Address
  readonly status: "deployed" | "present" | "missing"
}

const hasCode = (node: Anvil["Service"], address: Address) =>
  node.use("eth_getCode", (client) => client.getCode({ address })).pipe(
    Effect.map((code) => code !== undefined && code !== "0x")
  )

/** Where each contract stands on the chain at `node`. */
export const contractStatus = (node: Anvil["Service"], contracts: ReadonlyArray<Deployable>) =>
  Effect.forEach(
    contracts,
    ({ address, name }) =>
      Effect.map(
        hasCode(node, address),
        (present): Deployment => ({ name, address, status: present ? "present" : "missing" })
      )
  )

/** Deploys each contract not yet at its address, from Anvil's first unlocked account, and checks it landed there. */
export const deployContracts: (
  node: Anvil["Service"],
  contracts: ReadonlyArray<Deployable>
) => Effect.Effect<Array<Deployment>, DevnetError> = Effect.fnUntraced(
  function*(node: Anvil["Service"], contracts: ReadonlyArray<Deployable>) {
    // Anvil answers `anvil_nodeInfo`; a public node doesn't.
    const anvil = yield* node.request("anvil_nodeInfo").pipe(Effect.as(true), Effect.catch(() => Effect.succeed(false)))
    if (!anvil) {
      return yield* new DevnetError({
        operation: "deploying contracts",
        cause: "only a local Anvil chain (the devnet or a fork) can be deployed to"
      })
    }

    const deployments: Array<Deployment> = []
    for (const { address, initCode, name, salt } of contracts) {
      if (yield* hasCode(node, address)) {
        deployments.push({ name, address, status: "present" })
        continue
      }
      yield* node.send(`deploying ${name}`, { to: CREATE2_DEPLOYER, data: `${salt}${initCode.slice(2)}` })
      if (!(yield* hasCode(node, address))) {
        return yield* new DevnetError({ operation: `deploying ${name}`, cause: `it didn't land at ${address}` })
      }
      deployments.push({ name, address, status: "deployed" })
    }
    return deployments
  }
)
