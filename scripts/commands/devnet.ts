import { localDeployment } from "@bluechip/chain/deployments/Base"
import { Anvil } from "@bluechip/devnet/Anvil"
import { capture } from "@bluechip/devnet/capture/Capture"
import { publishCatalog } from "@bluechip/devnet/Catalogs"
import { Config, Console, Effect, FileSystem, Path, Redacted, Schema } from "effect"
import { Command } from "effect/cli"
import { gunzipSync } from "node:zlib"
import { Instance } from "prool"
import type { Hex } from "viem"

import { CREATE2_DEPLOYER } from "../contracts/artifacts.ts"
import { deployContracts } from "../contracts/deploy.ts"
import { CheckFailed, ToolFailed } from "../errors.ts"
import { Tools } from "../services/Tools.ts"
import { builtContracts } from "./contracts.ts"

/** Where the captured state lives: loaded by every devnet test worker. */
export const DEVNET_STATE = "packages/devnet/state/devnet.state.gz"

const Artifact = Schema.Struct({
  bytecode: Schema.Struct({ object: Schema.String }),
  deployedBytecode: Schema.Struct({ object: Schema.String })
})

// A Foundry artifact's creation or runtime code, from `out/` under `root`.
const artifactCode = Effect.fnUntraced(function*(root: string, name: string, kind: "bytecode" | "deployedBytecode") {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const text = yield* fs.readFileString(path.join(root, "out", `${name}.sol`, `${name}.json`))
  const artifact = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Artifact))(text)
  return artifact[kind].object as Hex
}, Effect.orDie)

const capture_ = Command.make("capture").pipe(
  Command.withDescription(
    "Rebuild the devnet's state from a fork of Base at BASE_FORK_BLOCK (reads BASE_FORK_RPC_URL; run with --env-file)"
  ),
  Command.withHandler(() =>
    Effect.gen(function*() {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const tools = yield* Tools
      const root = process.cwd()
      const { forkBlock, forkRpcUrl } = yield* Config.all({
        forkRpcUrl: Config.Redacted("BASE_FORK_RPC_URL"),
        forkBlock: Config.Int("BASE_FORK_BLOCK")
      }).pipe(
        Effect.mapError(() =>
          CheckFailed.make({
            check: "devnet capture",
            problems: ["Set BASE_FORK_RPC_URL and BASE_FORK_BLOCK (pnpm devnet:capture reads them from .env.local)."]
          })
        )
      )

      const helpers = path.join(root, "packages/devnet/contracts")
      const contracts = path.join(root, "contracts")
      yield* tools.run("forge", ["build", "--quiet"], { cwd: helpers })
      yield* tools.run("forge", ["build", "--quiet"], { cwd: contracts })
      const code = {
        mockFeed: yield* artifactCode(helpers, "MockFeed", "deployedBytecode"),
        poolSeeder: yield* artifactCode(helpers, "PoolSeeder", "deployedBytecode"),
        venues: {
          aggregator: yield* artifactCode(helpers, "SlipstreamAggregator", "bytecode"),
          settler: yield* artifactCode(helpers, "SlipstreamSettler", "bytecode"),
          allowanceHolder: yield* artifactCode(contracts, "PaperAllowanceHolder", "deployedBytecode")
        }
      }
      const policies = (yield* builtContracts(root)).map(({ address, initCode, label }) => ({
        label,
        address,
        initCode
      }))

      const state = yield* capture({
        deployment: localDeployment,
        forkRpcUrl: Redacted.value(forkRpcUrl),
        forkBlock: BigInt(forkBlock),
        code,
        policies,
        create2Deployer: CREATE2_DEPLOYER,
        log: (message) => console.log(`devnet: ${message}`)
      }).pipe(Effect.mapError((error) => ToolFailed.make({ tool: "devnet capture", output: error.message })))

      const file = path.join(root, DEVNET_STATE)
      yield* fs.makeDirectory(path.dirname(file), { recursive: true })
      yield* fs.writeFile(file, state)
      yield* Console.log(
        `devnet: wrote ${DEVNET_STATE} (${Math.round(state.length / 1024)} KB) from block ${forkBlock}`
      )
    })
  )
)

const deploy = Command.make("deploy").pipe(
  Command.withDescription(
    "Add bluechip's contracts missing from the devnet's state, deployed as the capture deploys them (no fork, no RPC)"
  ),
  Command.withHandler(() =>
    Effect.gen(function*() {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const root = process.cwd()
      const file = path.join(root, DEVNET_STATE)

      yield* (yield* Tools).run("forge", ["build", "--quiet"], { cwd: path.join(root, "contracts") })
      const built = yield* builtContracts(root)
      const loaded = path.join(yield* fs.makeTempDirectoryScoped(), "state.json")
      yield* fs.writeFile(loaded, gunzipSync(yield* fs.readFile(file)))

      // The same chain as the capture's bare Anvil, started from the captured state.
      const anvil = Instance.anvil({ hardfork: "base:Denim" as never, chainId: 8453, loadState: loaded, port: 18_649 })
      yield* Effect.acquireRelease(Effect.promise(() => anvil.start()), () => Effect.promise(() => anvil.stop()))
      const node = Anvil.make("http://localhost:18649")
      const result = yield* Effect.gen(function*() {
        const deployments = yield* deployContracts(node, built)
        // Publishing reads what was just deployed: the catalog after the contracts.
        const catalog = yield* publishCatalog(node, localDeployment)
        return { deployments, catalog, state: yield* node.dumpState }
      }).pipe(Effect.mapError((error) => ToolFailed.make({ tool: "devnet deploy", output: error.message })))

      for (const { address, name, status } of result.deployments) {
        yield* Console.log(`devnet: ${name} ${address} ${status}`)
      }
      yield* Console.log(`devnet: catalog ${result.catalog.catalog} ${result.catalog.status}`)
      const changed = result.deployments.some((deployment) => deployment.status !== "present") ||
        result.catalog.status !== "present"
      if (!changed) return
      yield* fs.writeFile(file, result.state)
      yield* Console.log(`devnet: wrote ${DEVNET_STATE} (${Math.round(result.state.length / 1024)} KB)`)
    }).pipe(Effect.scoped)
  )
)

export const devnet = Command.make("devnet").pipe(
  Command.withDescription("The local Base the tests run on"),
  Command.withSubcommands([capture_, deploy])
)
