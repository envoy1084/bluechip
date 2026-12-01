import { deploymentOf } from "@bluechip/chain/ChainDeployment"
import { localDeployment } from "@bluechip/chain/deployments/Base"
import { catalogInit, catalogOf, encodeCatalogInit } from "@bluechip/chain/policies/CatalogConfig"
import { Anvil } from "@bluechip/devnet/Anvil"
import { publishCatalog } from "@bluechip/devnet/Catalogs"
import type { DevnetError } from "@bluechip/devnet/DevnetError"
import { Console, Effect, FileSystem, Option, Path, Schema } from "effect"
import { Command, Flag } from "effect/cli"
import { parseEnv } from "node:util"
import { createPublicClient, type Hex, http, zeroAddress } from "viem"
import { privateKeyToAccount } from "viem/accounts"
import { base } from "viem/chains"

import { type BuiltContract, deployedModule, readBuiltContracts } from "../contracts/artifacts.ts"
import { contractStatus, deployContracts, type Deployment } from "../contracts/deploy.ts"
import { BYTECODE_DIR, writeBytecodeFixtures } from "../contracts/fixtures.ts"
import {
  broadcastCreations,
  BroadcastRun,
  completeRecords,
  DeploymentFile,
  type DeploymentSource,
  type DeploymentTransaction,
  PredictedPaper,
  sepoliaModule
} from "../contracts/records.ts"
import { CheckFailed, SetupError, ToolFailed } from "../errors.ts"
import { Tools } from "../services/Tools.ts"

/** Where the generated addresses and ABIs go. */
export const DEPLOYED_MODULE = "packages/chain/src/policies/Deployed.ts"

/** Where `contracts record --network sepolia` writes paper's addresses. */
export const SEPOLIA_MODULE = "packages/chain/src/deployments/Sepolia.ts"

/** Production's environment: its Base RPC (never printed), read for Base's scripts and the test fixtures. */
export const PRODUCTION_ENV = "deploy/.env.production"

/** Paper's server environment: its Base Sepolia RPC, the operator's key and BaseScan's key (never printed). */
export const PAPER_ENV = "deploy/.env.paper"

const CHAIN_IDS = { base: 8453, sepolia: 84_532 } as const

const contractsDir = Effect.gen(function*() {
  const path = yield* Path.Path
  return path.join(process.cwd(), "contracts")
})

const forge = Effect.fnUntraced(function*(
  args: ReadonlyArray<string>,
  env?: Readonly<Record<string, string>>
) {
  const cwd = yield* contractsDir
  yield* (yield* Tools).run("forge", args, { cwd, inherit: true, ...(env === undefined ? {} : { env }) })
})

/** A deploy environment file's settings; a missing file or setting is a setup problem, never printed. */
const readEnv = Effect.fn("contracts.readEnv")(function*(file: string, keys: ReadonlyArray<string>) {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const env = parseEnv(
    yield* fs.readFileString(path.join(process.cwd(), file)).pipe(
      Effect.mapError(() => SetupError.make({ message: `${file} is missing` }))
    )
  )
  const missing = keys.filter((key) => env[key] === undefined)
  if (missing.length > 0) return yield* SetupError.make({ message: `${file} needs ${missing.join(", ")}` })
  return env as Readonly<Record<string, string>>
})

/**
 * The environment forge's scripts read for `network`: its RPC by alias (`foundry.toml`'s `base`, `paper`), Base's for
 * paper's seed prices, and the operator's key; and the operator's address.
 */
const networkEnv = Effect.fn("contracts.networkEnv")(function*(network: "base" | "sepolia") {
  const production = yield* readEnv(PRODUCTION_ENV, ["BASE_RPC_URL"])
  if (network === "base") return { env: { BASE_RPC_URL: production["BASE_RPC_URL"]! }, operator: zeroAddress }

  const paper = yield* readEnv(PAPER_ENV, ["BASE_RPC_URL", "OPERATOR_PRIVATE_KEY"])
  const key = paper["OPERATOR_PRIVATE_KEY"]! as Hex
  return {
    env: {
      BASE_RPC_URL: production["BASE_RPC_URL"]!,
      PAPER_RPC_URL: paper["BASE_RPC_URL"]!,
      OPERATOR_PRIVATE_KEY: key
    },
    operator: privateKeyToAccount(key).address
  }
})

const alias = (network: "base" | "sepolia") => network === "base" ? "base" : "paper"

/** Each contract's prediction on Base, after `Status.s.sol`'s `predict()` writes it. */
export const builtContracts = Effect.fn("contracts.builtContracts")(function*(root: string) {
  const path = yield* Path.Path
  const contracts = path.join(root, "contracts")
  yield* (yield* Tools).run("forge", ["script", "script/Status.s.sol", "--sig", "predict()", "--quiet"], {
    cwd: contracts
  })
  return yield* readBuiltContracts(contracts)
})

/** Installs the Soldeer dependencies (`soldeer.lock` pins them) when a fresh checkout doesn't have them yet. */
const installDependencies = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  if (yield* fs.exists(`${yield* contractsDir}/dependencies`)) return
  yield* forge(["soldeer", "install"])
}).pipe(Effect.orDie)

const build = Command.make("build").pipe(
  Command.withDescription(`Build the contracts and write their addresses on Base and ABIs to ${DEPLOYED_MODULE}`),
  Command.withHandler(() =>
    Effect.gen(function*() {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      yield* installDependencies
      yield* forge(["build", "--quiet"])

      const contracts = yield* builtContracts(process.cwd())
      yield* fs.writeFileString(path.join(process.cwd(), DEPLOYED_MODULE), deployedModule(contracts))
      yield* (yield* Tools).run("pnpm", ["exec", "dprint", "fmt", DEPLOYED_MODULE])
      for (const { address, label } of contracts) yield* Console.log(`contracts: ${label} ${address}`)
    })
  )
)

const fork = Flag.Boolean("fork").pipe(
  Flag.withDefault(false),
  Flag.withDescription(`The fork tests (test/fork/), on Base through ${PRODUCTION_ENV}'s RPC`)
)

const test = Command.make("test", { fork }).pipe(
  Command.withDescription(
    "Check the contracts' formatting and lints, then run their offline tests (--fork: the fork tests)"
  ),
  Command.withHandler(({ fork }) =>
    Effect.gen(function*() {
      yield* installDependencies
      if (fork) {
        const { env } = yield* networkEnv("base")
        return yield* forge(["test"], { ...env, FOUNDRY_PROFILE: "fork" })
      }
      yield* forge(["fmt", "--check"])
      yield* forge(["lint", "--deny", "warnings"])
      yield* forge(["test"])
    })
  )
)

const snapshot = Command.make("snapshot", { fork }).pipe(
  Command.withDescription("Write the gas snapshots (contracts/snapshots/), each measured cold (--isolate)"),
  Command.withHandler(({ fork }) =>
    Effect.gen(function*() {
      yield* forge(["test", "--match-path", "test/gas/**", "--isolate"])
      if (!fork) return
      const { env } = yield* networkEnv("base")
      yield* forge(["test", "--isolate"], { ...env, FOUNDRY_PROFILE: "fork" })
    })
  )
)

const network = Flag.Literals("network", ["local", "base", "sepolia"]).pipe(
  Flag.withDefault("local"),
  Flag.withDescription(
    `local: an Anvil chain at --rpc-url; base: Base, from ${PRODUCTION_ENV}; sepolia: paper on Base Sepolia, from ${PAPER_ENV}`
  )
)

const rpcUrl = Flag.String("rpc-url").pipe(
  Flag.withDefault("http://localhost:8545"),
  Flag.withDescription("The local chain's JSON-RPC URL (default: the one `pnpm dev` runs)")
)

const broadcast = Flag.Boolean("broadcast").pipe(
  Flag.withDefault(false),
  Flag.withDescription("Send the transactions (without it, forge simulates the deploy against the chain)")
)

const measuredDepth = Flag.Boolean("measured-depth").pipe(
  Flag.withDefault(false),
  Flag.withDescription("Give paper's stock pools the depth measured on Base (research/v1/01-liquidity.md)")
)

const startFresh = Flag.Boolean("start-fresh").pipe(
  Flag.withDefault(false),
  Flag.withDescription(
    "After a broadcast that stopped part-way: archive its record and send only what is still missing (the script skips what's on chain)"
  )
)

const onChain = <A>(name: string, run: (node: Anvil["Service"]) => Effect.Effect<A, DevnetError>) => (url: string) =>
  run(Anvil.make(url)).pipe(
    Effect.mapError((error) => ToolFailed.make({ tool: `contracts ${name}`, output: String(error) }))
  )

const report = (deployments: ReadonlyArray<Deployment>) =>
  Effect.forEach(deployments, ({ address, name, status }) => Console.log(`contracts: ${name} ${address} ${status}`), {
    discard: true
  })

const deploy = Command.make("deploy", { network, rpcUrl, broadcast, measuredDepth, startFresh }).pipe(
  Command.withDescription(
    "Deploy bluechip's contracts with Foundry's scripts: to a local Anvil chain, Base (a dry run), or paper's to Base Sepolia"
  ),
  Command.withHandler(({ broadcast, measuredDepth, network, rpcUrl, startFresh }) =>
    Effect.gen(function*() {
      yield* installDependencies
      yield* forge(["build", "--quiet"])
      if (network === "local") {
        const built: ReadonlyArray<BuiltContract> = yield* builtContracts(process.cwd())
        const deployed = yield* onChain("deploy", (node) =>
          Effect.all({ contracts: deployContracts(node, built), catalog: publishCatalog(node, localDeployment) }))(
            rpcUrl
          )
        yield* report(deployed.contracts)
        return yield* Console.log(`contracts: catalog ${deployed.catalog.catalog} ${deployed.catalog.status}`)
      }
      // Base is deployed when v1's contracts are audited (phase 16): until then only its dry run.
      if (network === "base" && broadcast) {
        return yield* SetupError.make({
          message: "Base is deployed after the contracts' audit; run without --broadcast"
        })
      }

      const { env } = yield* networkEnv(network)
      const script = network === "base"
        ? ["script", "script/Deploy.s.sol"]
        : ["script", "script/PaperDeploy.s.sol", "--sig", "run(bool)", String(measuredDepth)]
      // `--slow` sends each transaction once the last one landed: paper's deploy is about a hundred of them, and a
      // load-balanced RPC answering a stale pending nonce fails a burst with "nonce too low".
      yield* forge([
        ...script,
        "--rpc-url",
        alias(network),
        ...(broadcast ? ["--broadcast", "--slow"] : []),
        ...(startFresh ? ["--start-fresh"] : [])
      ], env)
      // The network's catalog, as packages/chain builds it from the deployment (paper's predicted for this operator by
      // `contracts predict`), published once the contracts and the exchange it lists are there.
      const deployment = deploymentOf(network)
      if (!broadcast) {
        return yield* Console.log(`contracts: would publish the catalog at ${catalogOf(deployment)}`)
      }
      yield* forge([
        "script",
        "script/PublishCatalog.s.sol",
        "--sig",
        "run(bytes)",
        encodeCatalogInit(catalogInit(deployment)),
        "--rpc-url",
        alias(network),
        "--broadcast"
      ], env)
      yield* Console.log(
        `contracts: deployed, catalog at ${catalogOf(deployment)}; run contracts record --network ${network}`
      )
    })
  )
)

const remoteNetwork = Flag.Literals("network", ["base", "sepolia"]).pipe(
  Flag.withDescription(`base: Base, from ${PRODUCTION_ENV}; sepolia: paper on Base Sepolia, from ${PAPER_ENV}`)
)

const status = Command.make("status", { network, rpcUrl }).pipe(
  Command.withDescription("Show the pre-flight checks and whether each contract is at its address on a chain"),
  Command.withHandler(({ network, rpcUrl }) =>
    Effect.gen(function*() {
      if (network === "local") {
        const built = yield* builtContracts(process.cwd())
        return yield* report(yield* onChain("status", (node) => contractStatus(node, built))(rpcUrl))
      }
      const { env, operator } = yield* networkEnv(network)
      yield* forge(
        ["script", "script/Status.s.sol", "--sig", "run(address)", operator, "--rpc-url", alias(network)],
        env
      )
    })
  )
)

/** The compiler settings in a Foundry artifact's metadata, which fix a contract's bytecode. */
const ArtifactMetadata = Schema.Struct({
  metadata: Schema.Struct({
    compiler: Schema.Struct({ version: Schema.String }),
    settings: Schema.Struct({
      evmVersion: Schema.String,
      optimizer: Schema.Struct({ runs: Schema.Int }),
      viaIR: Schema.optionalKey(Schema.Boolean)
    })
  })
})

const record = Command.make("record", { network: remoteNetwork }).pipe(
  Command.withDescription(
    `Write contracts/deployments/<chainId>.json from the chain and the latest broadcast, and paper's ${SEPOLIA_MODULE}`
  ),
  Command.withHandler(({ network }) =>
    Effect.gen(function*() {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const tools = yield* Tools
      const contracts = yield* contractsDir
      const chainId = CHAIN_IDS[network]
      const file = path.join(contracts, "deployments", `${chainId}.json`)
      const decode = Schema.decodeUnknownEffect(Schema.fromJsonString(DeploymentFile))
      const previous = (yield* fs.exists(file))
        ? Option.some(yield* decode(yield* fs.readFileString(file)))
        : Option.none()

      const { env, operator } = yield* networkEnv(network)
      yield* forge(
        ["script", "script/Status.s.sol", "--sig", "record(address)", operator, "--rpc-url", alias(network)],
        env
      )
      const observed = yield* decode(yield* fs.readFileString(file))

      // The creating transactions, from the latest broadcast of this network's deploy script.
      const script = network === "base" ? "Deploy.s.sol" : "PaperDeploy.s.sol"
      const runFile = path.join(contracts, "broadcast", script, String(chainId), "run-latest.json")
      const run = (yield* fs.exists(runFile))
        ? yield* Schema.decodeUnknownEffect(Schema.fromJsonString(BroadcastRun))(yield* fs.readFileString(runFile))
        : { transactions: [] }
      const client = createPublicClient({ transport: http(network === "base" ? env.BASE_RPC_URL : env.PAPER_RPC_URL) })
      const created = new Map<string, DeploymentTransaction>()
      for (const [label, hash] of broadcastCreations(observed, run)) {
        const receipt = yield* Effect.tryPromise({
          try: () => client.getTransactionReceipt({ hash }),
          // viem's errors quote the RPC URL, which carries the provider's key.
          catch: () => ToolFailed.make({ tool: "contracts record", output: `reading the receipt of ${hash} failed` })
        })
        created.set(label, {
          transactionHash: hash,
          blockNumber: Number(receipt.blockNumber),
          blockHash: receipt.blockHash,
          deployer: receipt.from
        })
      }

      const commit = (yield* tools.run("git", ["rev-parse", "HEAD"])).trim()
      const sources = new Map<string, DeploymentSource>()
      for (const entry of Object.values(observed.contracts)) {
        const [source, name] = entry.artifact.split(":") as [string, string]
        const { metadata } = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(ArtifactMetadata))(
          yield* fs.readFileString(path.join(contracts, "out", source, `${name}.json`))
        )
        sources.set(entry.artifact, {
          commit,
          compiler: metadata.compiler.version,
          evmVersion: metadata.settings.evmVersion,
          optimizerRuns: metadata.settings.optimizer.runs,
          viaIR: metadata.settings.viaIR ?? false
        })
      }

      const completed = completeRecords(observed, Option.getOrUndefined(previous), created, (entry) =>
        sources.get(entry.artifact)!)
      if (completed.problems.length > 0) {
        return yield* CheckFailed.make({ check: "contracts record", problems: [...completed.problems] })
      }
      yield* fs.writeFileString(file, `${JSON.stringify(completed.file, null, 2)}\n`)
      yield* Console.log(`contracts: recorded ${Object.keys(completed.file.contracts).length} contracts in ${file}`)

      if (network !== "sepolia") {
        return
      }
      yield* fs.writeFileString(path.join(process.cwd(), SEPOLIA_MODULE), sepoliaModule(completed.file, false))
      yield* tools.run("pnpm", ["exec", "dprint", "fmt", SEPOLIA_MODULE])
      yield* Console.log(`contracts: wrote ${SEPOLIA_MODULE}`)
    })
  )
)

const predict = Command.make("predict").pipe(
  Command.withDescription(
    `Write ${SEPOLIA_MODULE} from where paper's contracts go for the operator in ${PAPER_ENV}, before it's deployed`
  ),
  Command.withHandler(() =>
    Effect.gen(function*() {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const contracts = yield* contractsDir
      const { operator } = yield* networkEnv("sepolia")

      yield* forge(["build", "--quiet"])
      yield* (yield* Tools).run("forge", [
        "script",
        "script/Status.s.sol",
        "--sig",
        "predictPaper(address)",
        operator,
        "--quiet"
      ], { cwd: contracts })
      const predicted = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(PredictedPaper))(
        yield* fs.readFileString(path.join(contracts, "out", "predicted", "84532.json"))
      )

      yield* fs.writeFileString(path.join(process.cwd(), SEPOLIA_MODULE), sepoliaModule(predicted, true))
      yield* (yield* Tools).run("pnpm", ["exec", "dprint", "fmt", SEPOLIA_MODULE])
      yield* Console.log(`contracts: wrote ${SEPOLIA_MODULE} for operator ${operator} (predicted)`)
    })
  )
)

const verify = Command.make("verify", { network: remoteNetwork }).pipe(
  Command.withDescription("Verify every recorded contract's source on BaseScan (Etherscan's v2 API)"),
  Command.withHandler(({ network }) =>
    Effect.gen(function*() {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const contracts = yield* contractsDir
      const chainId = CHAIN_IDS[network]
      const { BASESCAN_API_KEY: apiKey } = yield* readEnv(PAPER_ENV, ["BASESCAN_API_KEY"])
      const deployed = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(DeploymentFile))(
        yield* fs.readFileString(path.join(contracts, "deployments", `${chainId}.json`))
      )

      // forge reads the key from its environment, so it never appears on a command line, and skips a contract verified
      // before. BaseScan's queue can take minutes.
      const unverified: Array<string> = []
      for (const [label, entry] of Object.entries(deployed.contracts)) {
        // The record names an artifact as `File.sol:Name`; forge verifies by source path (`src/paper/File.sol:Name`),
        // which the build's metadata gives.
        const [file, name] = entry.artifact.split(":")
        const built = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Struct({
          metadata: Schema.Struct({
            settings: Schema.Struct({ compilationTarget: Schema.Record(Schema.String, Schema.String) })
          })
        })))(yield* fs.readFileString(path.join(contracts, "out", file!, `${name}.json`)))
        const target = Object.entries(built.metadata.settings.compilationTarget)[0]!
        const verified = yield* (yield* Tools).run("forge", [
          "verify-contract",
          entry.address,
          `${target[0]}:${target[1]}`,
          "--chain",
          String(chainId),
          "--verifier",
          "etherscan",
          "--constructor-args",
          entry.args,
          "--watch",
          "--retries",
          "30",
          "--delay",
          "10"
        ], { cwd: contracts, env: { ETHERSCAN_API_KEY: apiKey! } }).pipe(
          Effect.as(true),
          Effect.catchTag("ToolFailed", () => Effect.succeed(false))
        )
        if (!verified) unverified.push(label)
        yield* Console.log(`contracts: ${verified ? "verified" : "not verified"} ${label} ${entry.address}`)
      }
      if (unverified.length > 0) {
        return yield* CheckFailed.make({
          check: "contracts verify",
          problems: unverified.map((l) => `${l} isn't verified`)
        })
      }
    })
  )
)

const block = Flag.String("block").pipe(
  Flag.optional,
  Flag.withDescription("The Base block to read the fixtures at (default: the latest)")
)

const fixtures = Command.make("fixtures", { block }).pipe(
  Command.withDescription(`Read the account stack's bytecode from Base into ${BYTECODE_DIR}, at one block`),
  Command.withHandler(({ block }) =>
    Effect.gen(function*() {
      const path = yield* Path.Path
      const root = process.cwd()
      const { BASE_RPC_URL: url } = yield* readEnv(PRODUCTION_ENV, ["BASE_RPC_URL"])

      const client = createPublicClient({ chain: base, transport: http(url) })
      const at = Option.isSome(block)
        ? BigInt(block.value)
        : yield* Effect.tryPromise({
          try: () => client.getBlockNumber(),
          catch: () => ToolFailed.make({ tool: "contracts fixtures", output: "reading Base's latest block failed" })
        })
      const manifest = yield* writeBytecodeFixtures(
        (address, blockNumber) => client.getCode({ address, blockNumber }),
        base.id,
        at,
        path.join(root, BYTECODE_DIR)
      )
      for (const contract of manifest.contracts) {
        yield* Console.log(`contracts: ${contract.name} ${contract.address} ${contract.codeHash}`)
      }
      yield* Console.log(`contracts: wrote ${manifest.contracts.length} fixtures at Base block ${manifest.block}`)
    })
  )
)

export const contracts = Command.make("contracts").pipe(
  Command.withDescription("bluechip's onchain contracts (Foundry, in contracts/)"),
  Command.withSubcommands([build, test, snapshot, deploy, status, record, predict, verify, fixtures])
)
