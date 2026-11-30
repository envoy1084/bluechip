// What `contracts build` hands the TypeScript side. The contracts, their labels and constructor arguments are Foundry's
// (`contracts/script/config/Contracts.sol`); `Status.s.sol`'s `predict()` writes where each goes on Base and the devnet
// (CREATE2 through the Arachnid deployer, salt `keccak256(label)`), and this reads it with each ABI.
import { Effect, FileSystem, Path, Schema } from "effect"
import type { Abi, Address, Hex } from "viem"

import { SetupError } from "../errors.ts"

/** The deterministic deployment proxy every chain (and Anvil) has, which Namera deploys through too. */
export const CREATE2_DEPLOYER: Address = "0x4e59b44847b379578588920cA78FbF26c0B4956C"

/** Chainlink's L2 sequencer uptime feed on Base. */
export const SEQUENCER_FEED: Address = "0xBCF85224fc0756B9Fa45aA7892530B47e10b6433"

/** Where `Status.s.sol`'s `predict()` writes Base's addresses, from `contracts/`. */
export const PREDICTED = "out/predicted/8453.json"

const Hex = Schema.TemplateLiteral(["0x", Schema.String]).check(Schema.isPattern(/^0x[0-9a-fA-F]*$/))

/** `out/predicted/8453.json`: each contract by label. */
const Predicted = Schema.Record(
  Schema.String,
  Schema.Struct({ artifact: Schema.String, address: Hex, salt: Hex, initcode: Hex })
)

/** A contract `contracts build` predicted: its label, contract name, ABI, initcode and address on Base. */
export interface BuiltContract {
  readonly label: string
  readonly name: string
  readonly abi: Abi
  readonly salt: Hex
  readonly initCode: Hex
  readonly address: Address
}

/** The contract a Foundry artifact identifier names: `TradeGuard.sol:TradeGuard` is `TradeGuard`. */
export const contractName = (artifact: string): string => artifact.slice(artifact.indexOf(":") + 1)

/** Each contract `predict()` wrote, with its ABI from the Foundry build in `contracts`. */
export const readBuiltContracts = Effect.fn("contracts.readBuiltContracts")(function*(contracts: string) {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path

  const file = path.join(contracts, PREDICTED)
  if (!(yield* fs.exists(file))) {
    return yield* SetupError.make({ message: `${PREDICTED} is missing: run node scripts/bin.ts contracts build` })
  }
  const predicted = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Predicted))(yield* fs.readFileString(file))

  return yield* Effect.forEach(Object.entries(predicted), ([label, entry]) =>
    Effect.gen(function*() {
      const name = contractName(entry.artifact)
      const source = entry.artifact.slice(0, entry.artifact.indexOf(":"))
      const text = yield* fs.readFileString(path.join(contracts, "out", source, `${name}.json`))
      const { abi } = yield* Schema.decodeUnknownEffect(
        Schema.fromJsonString(Schema.Struct({ abi: Schema.Array(Schema.Unknown) }))
      )(text)
      return {
        label,
        name,
        abi: abi as Abi,
        salt: entry.salt,
        initCode: entry.initcode,
        address: entry.address as Address
      } satisfies BuiltContract
    }))
}, Effect.orDie)

/** The generated TypeScript module of each contract's ABI and address, for `packages/chain/src/policies/Deployed.ts`. */
export const deployedModule = (contracts: ReadonlyArray<BuiltContract>): string => {
  const exports = contracts.map(({ abi, address, label, name }) => {
    const binding = name[0]!.toLowerCase() + name.slice(1)
    return [
      `/**\n * \`${name}\` (\`${label}\`): its address on Base and the devnet.\n *\n * @stability unstable\n * @category contracts\n * @since 0.0.0\n */`,
      `export const ${binding}: Address = "${address}"`,
      "",
      `/**\n * \`${name}\`'s ABI.\n *\n * @stability unstable\n * @category abis\n * @since 0.0.0\n */`,
      `export const ${binding}Abi = ${JSON.stringify(abi)} as const`
    ].join("\n")
  })
  return [
    "/**",
    " * bluechip's onchain policies: their addresses and ABIs. Written by `node scripts/bin.ts contracts build` from the",
    " * Foundry build in `contracts/`; do not edit.",
    " *",
    " * @since 0.0.0",
    " */",
    "import type { Address } from \"viem\"",
    "",
    exports.join("\n\n"),
    ""
  ].join("\n")
}
