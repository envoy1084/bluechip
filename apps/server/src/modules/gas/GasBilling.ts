// What Alchemy billed for each operation bluechip sponsored, from its Gas Manager Admin API: the policy's sponsorships
// (`GET https://manage.g.alchemy.com/api/gasManager/policy/{id}/sponsorships`, with an access key), newest first,
// read back a few days each run. Each mined one's `confirmedTotalUsd` is recorded beside what bluechip worked out
// (`GasPolicy.billed`); an operation the two disagree on by more than a tenth (and a cent) is logged and counted, so a
// change in how Alchemy charges shows up in a day rather than on the invoice.
import * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Schema from "effect/Schema"
import { count, GasBilled, GasBillingDrift, record } from "../../platform/telemetry/Metrics.ts"
import { GasPolicy } from "./GasPolicy.ts"

const ADMIN_API = "https://manage.g.alchemy.com/api/gasManager/policy"
// Sponsorships granted longer ago than this are settled and read: a run stops paging there.
const LOOKBACK = { days: 3 }
const PAGE_SIZE = 100
// A run reads at most this many pages, however busy the policy was.
const MAX_PAGES = 50
const DRIFT_SHARE = 0.1
const DRIFT_FLOOR_USD = 0.01

// One page of a policy's sponsorships, as much of it as bluechip reads.
const SponsorshipsPage = Schema.Struct({
  data: Schema.Struct({
    after: Schema.NullishOr(Schema.String),
    sponsorships: Schema.Array(Schema.Struct({
      uoHash: Schema.String,
      status: Schema.String,
      grantedAt: Schema.Union([Schema.String, Schema.Number]),
      confirmedTotalUsd: Schema.optional(Schema.NullOr(Schema.Number))
    }))
  })
})

/** What a run found: how many sponsorships it billed now, and how many of them disagreed with bluechip's cost. */
export interface BillingRun {
  readonly billed: number
  readonly drifted: number
}

/** Alchemy's bill for bluechip's sponsored operations. */
export class GasBilling extends Context.Service<GasBilling, {
  /** Reads the policy's recent sponsorships and records each mined one's bill; nothing without an access key. */
  readonly reconcile: Effect.Effect<BillingRun>
}>()("@bluechip/server/GasBilling") {
  static readonly layer = Layer.effect(
    GasBilling,
    Effect.gen(function*() {
      const gas = yield* GasPolicy
      const http = (yield* HttpClient.HttpClient).pipe(HttpClient.filterStatusOk)
      const accessKey = yield* Config.option(Config.Redacted("ALCHEMY_ACCESS_KEY"))
      const policyId = yield* Config.option(Config.String("ALCHEMY_GAS_POLICY_ID"))
      const sponsorship = yield* Config.String("GAS_SPONSORSHIP").pipe(Config.withDefault("none"))

      if (Option.isNone(accessKey) || Option.isNone(policyId) || sponsorship === "none") {
        return GasBilling.of({ reconcile: Effect.succeed({ billed: 0, drifted: 0 }) })
      }

      const page = (after: string | null) =>
        http.execute(
          HttpClientRequest.get(`${ADMIN_API}/${policyId.value}/sponsorships`).pipe(
            HttpClientRequest.setUrlParams({ limit: String(PAGE_SIZE), ...(after === null ? {} : { after }) }),
            HttpClientRequest.bearerToken(Redacted.value(accessKey.value))
          )
        ).pipe(
          Effect.flatMap(HttpClientResponse.schemaBodyJson(SponsorshipsPage))
        )

      const reconcile = Effect.gen(function*() {
        const since = DateTime.toEpochMillis(DateTime.subtract(yield* DateTime.now, LOOKBACK))
        let billed = 0
        let drifted = 0
        let after: string | null = null

        for (let pages = 0; pages < MAX_PAGES; pages++) {
          const { data }: typeof SponsorshipsPage.Type = yield* page(after)
          for (const sponsorship of data.sponsorships) {
            const usd = sponsorship.confirmedTotalUsd
            if (sponsorship.status !== "MINED" || usd === undefined || usd === null) continue

            const recorded = yield* gas.billed(sponsorship.uoHash, usd)
            if (recorded === null) continue
            billed++
            yield* record(GasBilled, usd, {})
            if (recorded.recordedUsd === null) continue
            const apart = Math.abs(usd - recorded.recordedUsd)
            if (apart <= Math.max(DRIFT_FLOOR_USD, usd * DRIFT_SHARE)) continue
            drifted++
            yield* count(GasBillingDrift, {})
            yield* Effect.logWarning(
              `Operation ${sponsorship.uoHash}: Alchemy billed $${usd}, bluechip worked out $${recorded.recordedUsd}`
            )
          }

          // Granted is a Unix time, in seconds or milliseconds.
          const oldest = Math.min(...data.sponsorships.map((each) => {
            const at = Number(each.grantedAt)
            return at < 1e12 ? at * 1000 : at
          }))
          if (data.after === null || data.after === undefined || data.sponsorships.length === 0 || oldest < since) {
            break
          }
          after = data.after
        }
        return { billed, drifted }
      }).pipe(
        Effect.catch((error) =>
          Effect.logWarning("Alchemy's sponsorships couldn't be read", error).pipe(
            Effect.as({ billed: 0, drifted: 0 })
          )
        ),
        Effect.withSpan("GasBilling.reconcile")
      )

      return GasBilling.of({ reconcile })
    })
  )
}
