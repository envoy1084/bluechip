// The suite's own bluechip: a fresh database, a devnet (Anvil from the captured state, and Alto), the server and the
// web app, each on a port of its own, so a run never touches `pnpm dev`'s database, chain or ports and needs no RPC.
import { BUNDLER_KEYS } from "@bluechip/devnet/Accounts"
import { Anvil } from "@bluechip/devnet/Anvil"
import * as Clock from "@bluechip/devnet/Clock"
import { BASE_FEE_WEI } from "@bluechip/devnet/Fees"
import { chromium } from "@playwright/test"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import { type ChildProcess, execFileSync, spawn } from "node:child_process"
import { randomBytes } from "node:crypto"
import * as fs from "node:fs"
import * as path from "node:path"
import { parseEnv } from "node:util"
import { gunzipSync } from "node:zlib"
import { createServer, type ViteDevServer } from "vite"
import { alignPrices, keepPricesAligned } from "./prices.ts"

const root = path.resolve(import.meta.dirname, "../../..")

/** Where everything listens: next to `pnpm dev`'s ports (3000, 8080, 8545, 4337 and its runner's 34431), never on them. */
export const PORTS = { web: 13000, server: 18080, anvil: 18545, alto: 14337, runner: 18431 } as const

export const urls = {
  web: `http://localhost:${PORTS.web}`,
  server: `http://localhost:${PORTS.server}`,
  anvil: `http://localhost:${PORTS.anvil}`,
  alto: `http://localhost:${PORTS.alto}`
} as const

export const DATABASE = "bluechip_e2e"

/** The engine's database, next to the app's. */
const ENGINE_DATABASE = "bluechip_e2e_engine"

/** Valkey's database for the suite: development uses 0, the server's tests 1. */
const VALKEY_URL = "redis://localhost:6379/2"

/** The object store's bucket for the suite's exports (`docker/s3.json`'s development credentials). */
const STORAGE = {
  STORAGE_ENDPOINT: "http://localhost:9000",
  STORAGE_BUCKET: "bluechip-e2e",
  STORAGE_ACCESS_KEY_ID: "bluechip",
  STORAGE_SECRET_ACCESS_KEY: "bluechip-dev-secret"
} as const

/** Where the stack keeps its logs and the chain's unpacked state (git ignores `.data/`). */
export const dataDir = path.join(root, "apps/e2e/.data")

const postgres = (sql: string) =>
  execFileSync("docker", ["compose", "exec", "-T", "postgres", "psql", "-U", "bluechip", "-d", "postgres", "-c", sql], {
    cwd: root,
    stdio: "pipe"
  })

const compose = (args: ReadonlyArray<string>) =>
  execFileSync("docker", ["compose", ...args], { cwd: root, stdio: "pipe" })

const assertFree = (port: number) => {
  let pids = ""
  try {
    pids = execFileSync("lsof", ["-ti", `tcp:${port}`, "-sTCP:LISTEN"], { encoding: "utf8" }).trim()
  } catch {
    return
  }
  if (pids !== "") throw new Error(`e2e: port ${port} is in use (pid ${pids}); stop what runs there first`)
}

// Set once the stack stops, so processes ending on its signal aren't reported as crashes.
let stopping = false

const start = (name: string, command: string, args: ReadonlyArray<string>, env: Record<string, string> = {}) => {
  const log = fs.openSync(path.join(dataDir, `${name}.log`), "w")
  const child = spawn(command, args, {
    cwd: root,
    env: { ...process.env, ...env },
    stdio: ["ignore", log, log]
  })
  child.on("exit", (code) => {
    if (!stopping && code !== null && code !== 0) {
      process.stderr.write(`e2e: ${name} exited with ${code}, see ${dataDir}/${name}.log\n`)
    }
  })
  return child
}

// The stack takes a few seconds to start (the server builds its engine, Alto checks the chain); waiting is a loop
// on the real thing answering, bounded by a deadline.
const waitFor = async (name: string, ready: () => Promise<boolean>, seconds = 120) => {
  const deadline = Date.now() + seconds * 1000
  while (Date.now() < deadline) {
    if (await ready().catch(() => false)) return
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  throw new Error(`e2e: ${name} didn't start in ${seconds} s, see ${dataDir}/${name}.log`)
}

const answersRpc = (url: string, method: string) => async () => {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params: [] })
  })
  return response.ok
}

/**
 * With `BLUECHIP_E2E_LIVE=1`, the server's assistant on Anthropic's models: the key (and model ids, if set) from
 * `apps/server/.env.local`, handed to the server process only. `ASSISTANT_MODEL` and `ASSISTANT_SMALL_MODEL` in the
 * run's environment win over the file's.
 */
const pick = (name: string, value: string | undefined): Record<string, string> =>
  value === undefined || value === "" ? {} : { [name]: value }

const liveAssistant = (): Record<string, string> => {
  if (process.env["BLUECHIP_E2E_LIVE"] !== "1") return {}
  const file = path.join(root, "apps/server/.env.local")
  const env = fs.existsSync(file) ? parseEnv(fs.readFileSync(file, "utf8")) : {}
  const key = env["ANTHROPIC_API_KEY"] ?? process.env["ANTHROPIC_API_KEY"]
  if (key === undefined || key === "") {
    throw new Error("e2e: BLUECHIP_E2E_LIVE=1 needs ANTHROPIC_API_KEY in apps/server/.env.local")
  }
  return {
    BLUECHIP_E2E_LIVE: "1",
    ANTHROPIC_API_KEY: key,
    // The run's own model ids (the evals compare models) before the file's.
    ...pick("ASSISTANT_MODEL", process.env["ASSISTANT_MODEL"] ?? env["ASSISTANT_MODEL"]),
    ...pick("ASSISTANT_SMALL_MODEL", process.env["ASSISTANT_SMALL_MODEL"] ?? env["ASSISTANT_SMALL_MODEL"])
  }
}

/** A running stack; `stop` ends every process it started. */
interface Stack {
  readonly stop: () => Promise<void>
}

export const startStack = async (): Promise<Stack> => {
  for (const port of Object.values(PORTS)) assertFree(port)
  fs.mkdirSync(dataDir, { recursive: true })

  const children: Array<ChildProcess> = []
  let web: ViteDevServer | undefined
  let stopClock = () => {}
  let stopPrices = () => {}
  const stop = async () => {
    stopping = true
    stopClock()
    stopPrices()
    await web?.close()
    for (const child of children) child.kill("SIGTERM")
    await Promise.all(children.map((child) =>
      child.exitCode !== null || child.signalCode !== null ?
        undefined :
        new Promise((resolve) => child.once("exit", resolve))
    ))
  }

  try {
    // New databases and an empty Valkey every run: tests make their own users, and nothing is left from the run
    // before. The app reaches Postgres directly: the suite runs one server, with no pool to share.
    compose(["up", "-d", "--wait", "postgres", "valkey", "storage"])
    for (const database of [DATABASE, ENGINE_DATABASE]) {
      postgres(`DROP DATABASE IF EXISTS ${database} WITH (FORCE)`)
      postgres(`CREATE DATABASE ${database} OWNER bluechip`)
    }
    compose(["exec", "-T", "valkey", "valkey-cli", "-n", "2", "FLUSHDB"])
    // The bucket, unless an earlier run made it (making it again fails).
    const bucket = STORAGE.STORAGE_BUCKET
    compose([
      "exec",
      "-T",
      "storage",
      "sh",
      "-c",
      `echo s3.bucket.list | weed shell | grep -qw ${bucket} || echo 's3.bucket.create -name ${bucket}' | weed shell`
    ])
    const databaseUrl = `postgres://bluechip:bluechip@localhost:5432/${DATABASE}`
    execFileSync("node", ["apps/server/src/bin/migrate.ts"], {
      cwd: root,
      env: { ...process.env, DATABASE_URL: databaseUrl },
      stdio: "pipe"
    })

    const state = path.join(dataDir, "devnet.state.json")
    fs.writeFileSync(state, gunzipSync(fs.readFileSync(path.join(root, "packages/devnet/state/devnet.state.gz"))))
    children.push(start("anvil", "anvil", [
      "--hardfork",
      "base:Denim",
      "--chain-id",
      "8453",
      "--port",
      String(PORTS.anvil),
      "--load-state",
      state,
      "--block-base-fee-per-gas",
      String(BASE_FEE_WEI),
      // A block every 2 s, like Base; its clock is kept at the real one below.
      "--block-time",
      "2"
    ]))
    await waitFor("anvil", answersRpc(urls.anvil, "eth_chainId"))

    // Loading the state brings back the capture's clock and base fee: run now, at Base's fee. The chain keeps the real
    // clock (Alto checks operations against it), so on weekends and holidays prices read as paused, as on Base.
    const anvil = Anvil.make(urls.anvil)
    const now = Math.floor(Date.now() / 1000)
    await Effect.runPromise(Effect.all([
      anvil.setTime(now),
      anvil.request("anvil_setNextBlockBaseFeePerGas", [`0x${BASE_FEE_WEI.toString(16)}`]),
      anvil.mine()
    ], { discard: true }))
    await alignPrices(anvil, now)
    // An agent's operation is bounded to its latest block's UTC day, and Alto checks that against the real clock: on
    // Base's hardfork Anvil's own clock falls behind.
    const clock = Effect.runFork(Effect.scoped(Effect.andThen(Clock.keep(anvil), Effect.never)))
    stopClock = () => void Effect.runFork(Fiber.interrupt(clock))
    stopPrices = keepPricesAligned(anvil).stop

    children.push(start("alto", path.join(root, "packages/devnet/node_modules/.bin/alto"), [
      "--rpc-url",
      urls.anvil,
      "--entrypoints",
      // EntryPoint v0.7.
      "0x0000000071727De22E5E9d8BAf0edAc6f37da032",
      "--executor-private-keys",
      BUNDLER_KEYS.executor,
      "--utility-private-key",
      BUNDLER_KEYS.utility,
      "--port",
      String(PORTS.alto),
      "--safe-mode",
      "true",
      "--bundle-mode",
      "auto",
      "--max-bundle-wait",
      "50",
      "--polling-interval",
      "50",
      "--log-level",
      "warn"
    ]))
    await waitFor("alto", answersRpc(urls.alto, "eth_supportedEntryPoints"))

    children.push(start("server", "node", ["apps/server/test/stack/main.ts"], {
      NODE_ENV: "development",
      PORT: String(PORTS.server),
      PUBLIC_ORIGIN: urls.web,
      RP_ID: "localhost",
      LOG_LEVEL: "Info",
      ROLE: "all",
      DATABASE_URL: databaseUrl,
      ENGINE_DATABASE_URL: `postgres://bluechip:bluechip@localhost:5432/${ENGINE_DATABASE}`,
      RUNNER_PORT: String(PORTS.runner),
      VALKEY_URL,
      ...STORAGE,
      AGENT_KEY_ENCRYPTION_KEY: randomBytes(32).toString("base64"),
      AUDIT_IP_SALT: randomBytes(16).toString("base64"),
      NETWORK: "local",
      BASE_RPC_URL: urls.anvil,
      BUNDLER: "local",
      BUNDLER_URL: urls.alto,
      GAS_SPONSORSHIP: "none",
      // A fact is written from its own block: the chain mines one every 2 s.
      CONFIRMATIONS: "0",
      // Runs go when they're due: specs don't wait out the open's spread.
      AUTOMATION_JITTER_SECONDS: "0",
      // Never the aggregators' live APIs: their routes are built for Base, not this devnet.
      AGGREGATORS_ENABLED: "false",
      ...liveAssistant()
    }))
    await waitFor("server", async () => (await fetch(`${urls.server}/health`)).ok)

    // The web app reads these through Vite, ahead of its own `.env.local`.
    process.env["SERVER_ORIGIN"] = urls.server
    process.env["VITE_NETWORK"] = "local"
    // The server's paths on the web app's origin, through Vite's proxy, whatever `.env.local` says.
    process.env["VITE_API_URL"] = ""
    // No made-up latency: a developer's `.env.local` may slow every request to see pages load.
    process.env["VITE_API_LATENCY_MS"] = "0"
    web = await createServer({
      configFile: path.join(root, "apps/web/vite.config.ts"),
      root: path.join(root, "apps/web"),
      // Its own optimizer cache, so a `pnpm dev` running alongside keeps its own.
      cacheDir: path.join(dataDir, "vite"),
      server: { port: PORTS.web, strictPort: true, hmr: false },
      logLevel: "warn"
    })
    await web.listen()

    // Vite builds the app's modules on the first request: four workers opening it at once could load a page while
    // they're still being built (a script that doesn't parse). One page loaded to its first screen builds them first.
    const browser = await chromium.launch()
    try {
      const page = await browser.newPage()
      await page.goto(`${urls.web}/welcome`)
      await page.getByRole("button", { name: "Create account with Face ID" }).waitFor({ timeout: 120_000 })
    } finally {
      await browser.close()
    }
    return { stop }
  } catch (error) {
    await stop()
    throw error
  }
}
