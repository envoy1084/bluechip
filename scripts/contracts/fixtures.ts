// The contracts' test fixtures from Base itself: the runtime bytecode of the account stack bluechip's policies run in
// (EntryPoint, Kernel, Namera's Smart Sessions and policies), each read at one pinned block, so offline Foundry tests
// etch the exact code Base runs at its real address instead of compiling stand-ins.
import { Effect, FileSystem, Path } from "effect"
import { type Address, type Hex, keccak256 } from "viem"

import { ToolFailed } from "../errors.ts"

/** A contract taken from Base for the fixtures, named for its file. */
export interface FixtureContract {
  readonly name: string
  readonly address: Address
}

/**
 * The account stack, at its canonical addresses on Base: EntryPoint v0.7 and its sender creator, Kernel 3.3 (factory,
 * implementation, the ECDSA validator Foundry tests use as a root owner), and Namera v2's contracts bluechip's sessions
 * use (Smart Sessions, its ECDSA session validator, `AllowPolicy`, `SessionHook`, the WebAuthn validator).
 */
export const FIXTURE_CONTRACTS: ReadonlyArray<FixtureContract> = [
  { name: "entrypoint-0.7", address: "0x0000000071727De22E5E9d8BAf0edAc6f37da032" },
  { name: "entrypoint-0.7-sender-creator", address: "0xEFC2c1444eBCC4Db75e7613d20C6a62fF67A167C" },
  { name: "kernel-3.3-factory", address: "0x2577507b78c2008Ff367261CB6285d44ba5eF2E9" },
  { name: "kernel-3.3-implementation", address: "0xd6CEDDe84be40893d153Be9d467CD6aD37875b28" },
  { name: "kernel-ecdsa-validator", address: "0x845ADb2C711129d4f3966735eD98a9F09fC4cE57" },
  { name: "namera-smart-session", address: "0x26e62071c25F003BA503898e0d716Cd98CEF6e80" },
  { name: "namera-ecdsa-session-validator", address: "0xee0a318cE5B01D2867a90fc216890Ab96cA6490F" },
  { name: "namera-allow-policy", address: "0xD7FFA7B9537E8E566E0BD261A6E55F36e09D51B4" },
  { name: "namera-session-hook", address: "0xC4a0D4dB5F4f51E19F4D164389Dbdd35c9743519" },
  { name: "namera-webauthn-validator", address: "0x2E041Cf8D0374D339EBaa86774baEEA36Af241a0" }
]

/** Where the bytecode fixtures live, from the repository root. */
export const BYTECODE_DIR = "contracts/test/fixtures/bytecode"

/** A fixture's file name: its name and address, as the Foundry loader reads it. */
export const fixtureFile = (contract: FixtureContract) => `${contract.name}@${contract.address}.hex`

/** Reads an address's runtime bytecode at a block: `undefined` or `0x` when it has none. */
export type ReadCode = (address: Address, block: bigint) => Promise<Hex | undefined>

/**
 * Reads every contract's runtime bytecode at `block` and writes it to `dir`, with `manifest.json` recording the chain,
 * the block and each code's hash, so a stale or edited fixture shows. Fails if any address has no code there.
 */
export const writeBytecodeFixtures = Effect.fn("contracts.writeBytecodeFixtures")(function*(
  readCode: ReadCode,
  chainId: number,
  block: bigint,
  dir: string
) {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  yield* fs.makeDirectory(dir, { recursive: true })

  const codes = yield* Effect.forEach(FIXTURE_CONTRACTS, (contract) =>
    Effect.tryPromise({
      try: () => readCode(contract.address, block),
      // viem's errors quote the RPC URL, which carries the provider's key: only the contract is named.
      catch: () => ToolFailed.make({ tool: "contracts fixtures", output: `reading ${contract.name}'s code failed` })
    }).pipe(
      Effect.flatMap((code) =>
        code === undefined || code === "0x"
          ? Effect.fail(
            ToolFailed.make({ tool: "contracts fixtures", output: `${contract.name} has no code at block ${block}` })
          )
          : Effect.succeed({ contract, code })
      )
    ), { concurrency: 4 })

  yield* Effect.forEach(codes, ({ code, contract }) => fs.writeFileString(path.join(dir, fixtureFile(contract)), code))
  const manifest = {
    chainId,
    block: block.toString(),
    contracts: codes.map(({ code, contract }) => ({
      name: contract.name,
      address: contract.address,
      codeHash: keccak256(code)
    }))
  }
  yield* fs.writeFileString(path.join(dir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`)
  return manifest
})
