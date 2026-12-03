import { assert, describe, it } from "@effect/vitest"
import { runsAsOwner } from "../../../src/config/StartupChecks.ts"

describe("runsAsOwner", () => {
  it.each(
    [
      {
        name: "the server's own user, the owner migrating",
        databaseUrl: "postgres://bluechip_server:a@bluechip-pgbouncer:6432/bluechip",
        migrationUrl: "postgres://bluechip:b@postgres:5432/bluechip",
        expected: false
      },
      {
        name: "the owner for both",
        databaseUrl: "postgres://bluechip:a@bluechip-pgbouncer:6432/bluechip",
        migrationUrl: "postgres://bluechip:a@postgres:5432/bluechip",
        expected: true
      },
      {
        name: "no migration URL: the migrations ran as the server's user",
        databaseUrl: "postgres://bluechip_server:a@bluechip-pgbouncer:6432/bluechip",
        migrationUrl: undefined,
        expected: true
      }
    ] as const
  )("$name", ({ databaseUrl, expected, migrationUrl }) => {
    assert.strictEqual(runsAsOwner(databaseUrl, migrationUrl), expected)
  })
})
