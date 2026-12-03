import { playwright } from "@vitest/browser-playwright"
import * as path from "node:path"
import { defineConfig, mergeConfig, type ViteUserConfig } from "vitest/config"

export const exclude = [
  "**/.*/**",
  "**/node_modules/**",
  "**/dist/**",
  "**/coverage/**",
  "**/test/fixtures/**",
  "**/*.d.ts",
  "**/*.config.*",
  "**/vitest.*"
]

const shared: ViteUserConfig = {
  server: { watch: { ignored: exclude } },
  resolve: { tsconfigPaths: true },
  test: {
    exclude,
    passWithNoTests: true,
    setupFiles: [path.join(import.meta.dirname, "vitest.setup.ts")],
    include: ["test/**/*.test.{ts,tsx}"]
  }
}

const project = (name: string, directory: string, config: ViteUserConfig = {}) =>
  mergeConfig(shared, mergeConfig({ root: directory, test: { name } }, config))

export default defineConfig({
  test: {
    passWithNoTests: true,
    projects: [
      project("scripts", "scripts"),
      project("domain", "packages/domain"),
      // The web app's pure logic (thread building, wording, amounts) needs no DOM. The viewer's own time zone is UTC
      // here, so times said in it read the same on every machine. Node 22 has `sessionStorage` (preview mode's panel
      // state) only behind a flag; from Node 25 it is on and the flag does nothing.
      project("web", "apps/web", {
        test: { include: ["test/unit/**/*.test.ts"], env: { TZ: "UTC" }, execArgv: ["--experimental-webstorage"] }
      }),
      // Chain tests run on the devnet: one Anvil and Alto per worker, from the captured state. Each worker is three busy
      // processes (Anvil, Alto and the tests), so these projects run as their own group, after the browser and pure
      // tests, with a few workers each: sharing the machine with Chromium, bundler round trips slowed past the timeout.
      ...[
        project("devnet", "packages/devnet", { test: { globalSetup: ["test/setup/devnet.ts"] } }),
        project("chain", "packages/chain", { test: { globalSetup: ["test/setup/devnet.ts"] } }),
        project("server", "apps/server", {
          test: { globalSetup: ["test/setup/devnet.ts", "test/setup/stores.ts", "test/setup/database.ts"] }
        })
      ].map((config) =>
        // A cold worker's first test starts a bundler and deploys an account: 15 s, not Vitest's default 5 (agreed with
        // the maintainer for the devnet-backed projects only). CI's runners take about three times as long over a flow of
        // several operations on the chain (an agent's lock, trade and switch), so there 60 s.
        // oxlint-disable-next-line landmines-testing/no-flake-masking
        mergeConfig(config, {
          test: { maxWorkers: 4, testTimeout: process.env["CI"] ? 60_000 : 15_000, sequence: { groupOrder: 1 } }
        })
      ),
      // The server's queries at scale (300,000 automations, 10,000 due at once): only with `pnpm test:load`.
      ...(process.env["BLUECHIP_LOAD_TESTS"] === "1"
        ? [(() => {
          const load = project("load", "apps/server", {
            test: { globalSetup: ["test/setup/devnet.ts", "test/setup/stores.ts", "test/setup/database.ts"] }
          })
          return {
            ...load,
            test: {
              ...load.test,
              include: ["test-load/**/*.test.ts"],
              maxWorkers: 1,
              // Seeding 300,000 rows takes longer than a test's usual budget.
              // oxlint-disable-next-line landmines-testing/no-flake-masking
              testTimeout: 300_000
            }
          }
        })()]
        : []),
      // Base's facts and bluechip's flows on forks of Base (each file its own): only with `pnpm test:fork`, which
      // deploys the contracts onto the fork first. One file at a time, so the RPC is read once into Anvil's cache.
      ...(process.env["BLUECHIP_FORK_TESTS"] === "1"
        ? [(() => {
          const fork = project("fork", "packages/chain")
          return {
            ...fork,
            test: {
              ...fork.test,
              include: ["test-fork/**/*.test.ts"],
              maxWorkers: 1,
              // A flow is several operations on a fork reading Base through the RPC on a cold cache.
              // oxlint-disable-next-line landmines-testing/no-flake-masking
              testTimeout: 120_000
            }
          }
        })()]
        : []),
      // Components run in real Chromium: real focus, keyboard and layout, no DOM fakes.
      project("ui", "packages/ui", {
        // Pre-bundle the UI libraries up front; discovering them mid-run reloads Vite and breaks React hooks.
        optimizeDeps: {
          include: [
            "react",
            "react-dom",
            "react/jsx-runtime",
            "@base-ui/react",
            "@base-ui/react/popover",
            "@number-flow/react",
            "torph/react",
            "skullet/react",
            "web-haptics",
            "glimm/react",
            "@tanstack/react-table",
            "embla-carousel-react",
            "qr-code-styling",
            "react-resizable-panels",
            "@tanstack/charts",
            "@tanstack/charts/mark/decorative",
            "@tanstack/charts/polar",
            "@tanstack/charts/react",
            "@tanstack/charts/react/tooltip",
            "@tanstack/charts/scales/band",
            "@tanstack/charts/scales/linear",
            "@tanstack/charts/tooltip",
            "streamdown",
            "@streamdown/code",
            "@streamdown/math"
          ]
        },
        test: {
          browser: { enabled: true, headless: true, provider: playwright(), instances: [{ browser: "chromium" }] }
        }
      })
    ]
  }
})
