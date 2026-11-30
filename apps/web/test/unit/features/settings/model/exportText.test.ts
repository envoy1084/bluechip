import { LimitReached } from "@bluechip/domain/Errors"
import { Export } from "@bluechip/domain/exports/Export"
import { ExportId } from "@bluechip/domain/Ids"
import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import { exportProblem, exportRow, taxYears } from "../../../../../src/features/settings/model/exportText.ts"

const now = new Date("2026-11-30T12:00:00Z")

describe("exportRow", () => {
  it.each(
    [
      {
        name: "building, asked for today",
        exported: {
          kind: "trades",
          format: "csv",
          taxYear: null,
          status: "building",
          url: null,
          expiresAt: null,
          createdAt: "2026-11-30T09:41:00Z"
        },
        expected: { kind: "trades", format: "csv", status: "building", requestedAt: "today at 09:41" }
      },
      {
        name: "ready, with its link until the day it runs out",
        exported: {
          kind: "realisedPnl",
          format: "json",
          taxYear: 2025,
          status: "ready",
          url: "https://files.bluechip.markets/export.json",
          expiresAt: "2026-12-06T18:02:00Z",
          createdAt: "2026-11-29T18:02:00Z"
        },
        expected: {
          kind: "realisedPnl",
          format: "json",
          taxYear: 2025,
          status: "ready",
          requestedAt: "yesterday at 18:02",
          href: "https://files.bluechip.markets/export.json",
          expiresOn: "Sun 6 Dec"
        }
      },
      {
        name: "ready, but its link ran out",
        exported: {
          kind: "audit",
          format: "csv",
          taxYear: null,
          status: "ready",
          url: "https://files.bluechip.markets/export.csv",
          expiresAt: "2026-11-30T12:00:00Z",
          createdAt: "2026-11-23T12:00:00Z"
        },
        expected: {
          kind: "audit",
          format: "csv",
          status: "ready",
          requestedAt: "on Mon 23 Nov",
          expiresOn: "Mon 30 Nov"
        }
      },
      {
        name: "failed",
        exported: {
          kind: "transfers",
          format: "csv",
          taxYear: null,
          status: "failed",
          url: null,
          expiresAt: null,
          createdAt: "2026-11-30T11:00:00Z"
        },
        expected: { kind: "transfers", format: "csv", status: "failed", requestedAt: "today at 11:00" }
      }
    ] as const
  )("$name", ({ expected, exported }) => {
    assert.deepStrictEqual(
      exportRow(
        new Export({
          ...exported,
          id: ExportId.make("export_01kbz7m3qa7x48m2q5r9t1v3wz"),
          expiresAt: exported.expiresAt === null ? null : DateTime.makeUnsafe(exported.expiresAt),
          createdAt: DateTime.makeUnsafe(exported.createdAt)
        }),
        now,
        "UTC"
      ),
      expected
    )
  })
})

describe("taxYears", () => {
  it("this year and the two before", () => {
    assert.deepStrictEqual(taxYears(now), [2026, 2025, 2024])
  })

  it("just after midnight UTC on 1 January, the new year leads", () => {
    assert.deepStrictEqual(taxYears(new Date("2027-01-01T02:00:00Z")), [2027, 2026, 2025])
  })
})

describe("exportProblem", () => {
  it("the plan's limit says it on its own", () => {
    assert.strictEqual(
      exportProblem(new LimitReached({ key: "exports.perMonth", limit: 5, used: 5, resetsAt: null })),
      undefined
    )
  })

  it("anything else", () => {
    assert.strictEqual(
      exportProblem(new Error("network")),
      "We couldn't ask for that export. Nothing was made, so try again."
    )
  })
})
