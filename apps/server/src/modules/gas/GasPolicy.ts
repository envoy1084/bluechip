// Who pays each operation's gas, decided once before it is signed: safety and owner operations are always sponsored;
// trades follow the user's gas mode (`payerFor`), sponsored while the month's budget, bluechip's daily cap and the
// sponsorship switch allow. A sponsored operation holds the most it can cost against the budget until its receipt
// (`gas_reservations`), so operations in flight can't overspend it together; at the receipt its cost is recorded
// (`GasPaid`) and the hold let go. Alchemy's Gas Manager policy limits sit behind this as the backstop.
//
// What an operation was charged, and whom, comes from who was decided to pay it (on its row since it was sent) and how
// the deployment sponsors (`GAS_SPONSORSHIP`), never from guessing at its receipt: bluechip's bill when sponsored
// (Alchemy's fee in), the USDC Circle's paymaster took, or, where nothing sponsors, the account's own ETH (on no
// meter). Alchemy's own bill for each sponsored operation is recorded beside it (`GasBilling`).
//
// The month's budget is the user's plan's (`gas.sponsoredUsdPerMonth`), the spend its meter (`gas.sponsoredUsd`).
import { ChainClient } from "@bluechip/chain/ChainClient"
import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import { ChainError } from "@bluechip/chain/ChainError"
import { baseFees } from "@bluechip/chain/gas/Fees"
import { circleUsdcOf } from "@bluechip/chain/gas/Paymasters"
import { l1Fee } from "@bluechip/chain/market/L1Fee"
import { ethPriceOrNull } from "@bluechip/chain/market/Prices"
import { fromRaw } from "@bluechip/chain/Units"
import { AgentGas } from "@bluechip/domain/agents/Agent"
import type { DomainEvent } from "@bluechip/domain/events/Catalog"
import {
  costUsd,
  maxCostWei,
  type OperationCost,
  operationCost,
  type Sponsorship,
  usdOfWei
} from "@bluechip/domain/gas/Costs"
import {
  DEFAULT_GAS_MODE,
  type GasMode,
  GasMode as GasModes,
  type OperationKind,
  type Payer,
  payerFor
} from "@bluechip/domain/gas/Gas"
import { GasSetting } from "@bluechip/domain/gas/GasSetting"
import type { Address, UserId } from "@bluechip/domain/Ids"
import { periodOf } from "@bluechip/domain/plans/Plan"
import { and, eq, gt, inArray, ne, sql, sum } from "drizzle-orm"
import * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type { Hex, Log } from "viem"
import { Database, type Executor } from "../../platform/db/Database.ts"
import { EventLog } from "../../platform/eventlog/EventLog.ts"
import { Switches } from "../../platform/switches/Switches.ts"
import { count, GasDecided } from "../../platform/telemetry/Metrics.ts"
import { users } from "../accounts/tables.ts"
import { Analytics } from "../analytics/Analytics.ts"
import { Entitlements } from "../plans/Entitlements.ts"
import { usageEvents } from "../plans/tables.ts"
import { userOperations } from "../sending/tables.ts"
import { gasDays, gasReservations, gasSettings } from "./tables.ts"

/** What `decide` answers: who pays, or wait until the budget resets. */
export type GasDecision =
  | { readonly _tag: "Pay"; readonly payer: Payer }
  | { readonly _tag: "Wait"; readonly reason: "sponsoredGas"; readonly until: DateTime.Utc }

/** An included operation, as its receipt and its bundle tell it, for `record`. */
export interface IncludedOperation {
  readonly userId: UserId
  /** Its gas hold's key. */
  readonly key: string
  readonly account: Address
  readonly included: Extract<DomainEvent, { readonly _tag: "UserOperationIncluded" }>
  /** Its bundle's gas and logs: Circle's paymaster takes its charge in the bundle's validation (`circleUsdcOf`). */
  readonly bundle: { readonly gasUsed: bigint; readonly operationsGasUsed: bigint; readonly logs: ReadonlyArray<Log> }
  /** ETH's price (8 decimals) when it was read, `null` when it couldn't be. */
  readonly ethUsd: bigint | null
}

/** What an operation was charged, and whom; `usd` is `null` when it was charged in ETH at a price not known. */
export interface RecordedGas extends OperationCost {
  readonly usd: number | null
}

/** How `GAS_SPONSORSHIP` sponsors: a value it doesn't know fails at start, never silently sponsoring nothing. */
export const sponsorshipConfig = Config.Literals(["alchemy-bso", "alchemy-paymaster", "none"], "GAS_SPONSORSHIP").pipe(
  Config.withDefault("none")
)

const SPONSORSHIPS: Readonly<Record<Config.Success<typeof sponsorshipConfig>, Sponsorship>> = {
  "alchemy-bso": "bundler",
  "alchemy-paymaster": "paymaster",
  none: "none"
}

const dayOf = (at: DateTime.Utc) => DateTime.formatIso(at).slice(0, 10)
const nextMonth = (at: DateTime.Utc) => DateTime.add(DateTime.startOf(at, "month"), { months: 1 })

/** Who pays gas, and what it cost. */
export class GasPolicy extends Context.Service<GasPolicy, {
  /**
   * Who pays the operation `key` of `kind`, holding `maxUsd` (the most it can cost) for it until `until` when it pays;
   * deciding again for the same key replaces its hold.
   */
  readonly decide: (input: {
    readonly userId: UserId
    readonly key: string
    readonly kind: OperationKind
    readonly maxUsd: number
    readonly until: DateTime.Utc
  }) => Effect.Effect<GasDecision>
  /**
   * The most an operation can cost in dollars, for its hold: its gas limits at the market's fees now (even when a
   * sponsor's fees are zero), plus its L1 fee estimated from `data` with a tenth to spare. Fails when the fees, the L1
   * fee or ETH's price can't be read: a hold is never priced at nothing.
   */
  readonly maxUsd: (operation: {
    readonly gasLimits: bigint
    readonly maxFeePerGas: bigint
    readonly data: Hex
    readonly payer: Payer
  }) => Effect.Effect<number, ChainError>
  /** Whether the user's agents' trades may be paid in USDC: Circle is here, the plan offers it and the mode allows it. */
  readonly mayPayUsdc: (userId: UserId) => Effect.Effect<boolean>
  /** Lets go of the operation's hold, when it never went out. */
  readonly release: (key: string) => Effect.Effect<void>
  /**
   * Records what an included operation was charged, in `tx`, and returns it: on its row, its hold gone, and, when it
   * was bluechip's or the person's cash and its dollars are known, its month's and day's counts and `GasPaid`. The
   * account's own ETH counts on no meter; a charge whose dollars aren't known waits for Alchemy's bill (`billed`).
   */
  readonly record: (tx: Executor, operation: IncludedOperation) => Effect.Effect<RecordedGas>
  /**
   * Alchemy's bill for a sponsored operation, recorded beside what bluechip worked out; an operation whose dollars
   * weren't known is counted at the bill. Returns how far the two are apart (`null` when nothing was worked out, or
   * the operation isn't one of bluechip's).
   */
  readonly billed: (userOpHash: string, usd: number) => Effect.Effect<{ readonly recordedUsd: number | null } | null>
  /** What the user's operations on `lane` (an agent's) paid this month, as their meters counted it. */
  readonly laneMonth: (userId: UserId, lane: number) => Effect.Effect<AgentGas>
  readonly setting: (userId: UserId) => Effect.Effect<GasSetting>
  readonly change: (userId: UserId, mode: GasMode) => Effect.Effect<GasSetting>
  /** Everyone's sponsored gas today, against bluechip's daily cap (`SPONSORED_GAS_USD_DAY`). */
  readonly today: Effect.Effect<{ readonly sponsoredUsd: number; readonly capUsd: number }>
}>()("@bluechip/server/GasPolicy") {
  static readonly layer = Layer.effect(
    GasPolicy,
    Effect.gen(function*() {
      const db = yield* Database
      const events = yield* EventLog
      const switches = yield* Switches
      const deployment = yield* ChainDeployment
      const entitlements = yield* Entitlements
      const analytics = yield* Analytics
      const dailyUsd = yield* Config.Number("SPONSORED_GAS_USD_DAY").pipe(Config.withDefault(500))
      const circle = yield* Config.Boolean("CIRCLE_PAYMASTER").pipe(Config.withDefault(true))
      const chain = yield* ChainClient
      const sponsorship = SPONSORSHIPS[yield* sponsorshipConfig]
      // Paper money's test USDC can't pay Circle's paymaster.
      const usdcAllowed = circle && deployment.gas.circlePaymaster !== null

      const modeOf = Effect.fnUntraced(function*(tx: Executor, userId: UserId) {
        const [row] = yield* tx.select({ mode: gasSettings.mode }).from(gasSettings)
          .where(eq(gasSettings.userId, userId as `user_${string}`))
        return row?.mode ?? DEFAULT_GAS_MODE
      })

      const decide = Effect.fn("GasPolicy.decide")(function*(input: {
        readonly userId: UserId
        readonly key: string
        readonly kind: OperationKind
        readonly maxUsd: number
        readonly until: DateTime.Utc
      }) {
        const now = yield* DateTime.now
        const sponsoring = yield* switches.require("sponsorship").pipe(
          Effect.as(true),
          Effect.orElseSucceed(() => false)
        )
        const monthlyUsd = yield* entitlements.limitOf(input.userId, "gas.sponsoredUsdPerMonth")
        const allowed = yield* modesOf(input.userId)

        const decided = yield* db.transaction((tx) =>
          Effect.gen(function*() {
            // The user's row, locked: two lanes deciding at once see each other's holds.
            yield* tx.select({ id: users.id }).from(users).where(eq(users.id, input.userId as `user_${string}`))
              .for("update")
            const [held] = yield* tx.select({ usd: sum(gasReservations.usd) }).from(gasReservations).where(and(
              eq(gasReservations.userId, input.userId as `user_${string}`),
              eq(gasReservations.payer, "sponsored"),
              ne(gasReservations.key, input.key),
              gt(gasReservations.until, now)
            ))
            // Read after the holds: an operation recorded in between counts twice (on the meter and as a hold), never
            // not at all.
            const spent = yield* entitlements.used(input.userId, "gas.sponsoredUsd", { tx })
            // Everyone's day, read but not locked: the cap is a backstop, and a hot row would serialise every trade.
            const [day] = yield* tx.select({ usd: gasDays.sponsoredUsd }).from(gasDays).where(
              eq(gasDays.day, dayOf(now))
            )
            const sponsoredLeft = sponsoring &&
              spent + Number(held?.usd ?? 0) + input.maxUsd <= monthlyUsd &&
              (day?.usd ?? 0) + input.maxUsd <= dailyUsd

            const payer = payerFor(input.kind, yield* modeOf(tx, input.userId), {
              sponsoredLeft,
              usdcAllowed: allowed.includes("usdcOnly")
            })
            if (payer === "wait") {
              return { _tag: "Wait", reason: "sponsoredGas", until: nextMonth(now) } satisfies GasDecision
            }

            yield* tx.insert(gasReservations).values({
              key: input.key,
              userId: input.userId as `user_${string}`,
              payer,
              usd: input.maxUsd,
              until: input.until,
              createdAt: now
            }).onConflictDoUpdate({
              target: gasReservations.key,
              set: { payer, usd: input.maxUsd, until: input.until }
            })
            return { _tag: "Pay", payer } satisfies GasDecision
          })
        ).pipe(Effect.orDie)
        yield* count(GasDecided, { kind: input.kind, payer: decided._tag === "Pay" ? decided.payer : "wait" })
        return decided
      })

      const maxUsd = Effect.fn("GasPolicy.maxUsd")(function*(operation: {
        readonly gasLimits: bigint
        readonly maxFeePerGas: bigint
        readonly data: Hex
        readonly payer: Payer
      }) {
        const [block, l1, ethUsd] = yield* Effect.all([
          chain.use("read the base fee", (client) => client.getBlock()),
          l1Fee(chain, operation.data),
          ethPriceOrNull(chain)
        ], { concurrency: "unbounded" })
        if (ethUsd === null) return yield* new ChainError({ operation: "read ETH's price", cause: "no price" })

        const market = baseFees(block.baseFeePerGas ?? BigInt(0)).maxFeePerGas
        const wei = maxCostWei({
          gasLimits: operation.gasLimits,
          maxFeePerGas: operation.maxFeePerGas > market ? operation.maxFeePerGas : market,
          l1Fee: l1 + l1 / BigInt(10),
          payer: operation.payer
        })
        return usdOfWei(wei, ethUsd)
      })

      const mayPayUsdc = Effect.fn("GasPolicy.mayPayUsdc")(function*(userId: UserId) {
        if (!(yield* modesOf(userId)).includes("usdcOnly")) return false
        return (yield* modeOf(db, userId).pipe(Effect.orDie)) !== "sponsoredOnly"
      })

      const release = (key: string) =>
        db.delete(gasReservations).where(eq(gasReservations.key, key)).pipe(Effect.orDie, Effect.asVoid)

      // A charge on its meter, the day's sponsored count and `GasPaid`: the person's cash or bluechip's sponsorship.
      // Once per operation: the caller holds its row locked, and a charge already on a meter is never booked again
      // (a receipt followed twice, or a bill for one recorded already).
      const book = Effect.fnUntraced(function*(tx: Executor, paid: {
        readonly userId: UserId
        readonly userOpHash: string
        readonly payer: "sponsored" | "usdc"
        readonly usd: number
        readonly gasUsed: bigint
      }) {
        const [booked] = yield* tx.select({ id: usageEvents.id }).from(usageEvents).where(and(
          eq(usageEvents.userId, paid.userId as `user_${string}`),
          eq(usageEvents.fact, paid.userOpHash),
          inArray(usageEvents.meter, ["gas.sponsoredUsd", "gas.usdcUsd"])
        )).pipe(Effect.orDie)
        if (booked !== undefined) return

        yield* entitlements.consume(
          paid.userId,
          paid.payer === "sponsored" ? "gas.sponsoredUsd" : "gas.usdcUsd",
          paid.usd,
          { fact: paid.userOpHash, limited: false, tx }
        ).pipe(Effect.orDie)
        if (paid.payer === "sponsored" && paid.usd > 0) {
          yield* tx.insert(gasDays).values({ day: dayOf(yield* DateTime.now), sponsoredUsd: paid.usd })
            .onConflictDoUpdate({
              target: gasDays.day,
              set: { sponsoredUsd: sql`${gasDays.sponsoredUsd} + ${paid.usd}` }
            }).pipe(Effect.orDie)
        }
        yield* events.append(tx, {
          _tag: "GasPaid",
          userOpHash: paid.userOpHash,
          payer: paid.payer,
          usd: paid.usd,
          gasUsed: paid.gasUsed
        }, { userId: paid.userId, account: null })
      })

      const record = Effect.fn("GasPolicy.record")(function*(executor: Executor, operation: IncludedOperation) {
        return yield* executor.transaction((tx) => recordIn(tx, operation)).pipe(Effect.orDie)
      })

      const recordIn = Effect.fnUntraced(function*(tx: Executor, operation: IncludedOperation) {
        const { included } = operation
        const userOpHash = included.userOpHash
        // Locked: two runners following the same receipt book it once (`book`).
        const [row] = yield* tx.select({ payer: userOperations.payer }).from(userOperations)
          .where(eq(userOperations.hash, userOpHash)).for("update").pipe(Effect.orDie)
        const decided = row?.payer ?? "sponsored"
        const circle = deployment.gas.circlePaymaster
        const taken = decided === "usdc" && circle !== null ?
          circleUsdcOf(operation.bundle.logs, userOpHash as `0x${string}`, {
            usdc: deployment.usdc,
            paymaster: circle,
            account: operation.account as `0x${string}`
          }) :
          null
        const cost = operationCost({
          decided,
          sponsorship,
          // What the account paid, in the app's units: rounded up, as a charge.
          circleUsdc: taken === null ? null : fromRaw(deployment, "USDC", taken, "up"),
          included: {
            ...included,
            bundleGasUsed: operation.bundle.gasUsed,
            bundleOperationsGasUsed: operation.bundle.operationsGasUsed
          }
        })
        const usd = costUsd(cost, operation.ethUsd)

        yield* tx.update(userOperations).set({ costUsd: usd, payer: cost.payer })
          .where(eq(userOperations.hash, userOpHash)).pipe(Effect.orDie)
        yield* tx.delete(gasReservations).where(eq(gasReservations.key, operation.key)).pipe(Effect.orDie)
        if (cost.payer !== "account" && usd !== null) {
          yield* book(tx, {
            userId: operation.userId,
            userOpHash,
            payer: cost.payer,
            usd,
            gasUsed: included.actualGasUsed
          })
        }
        if (usd === null) yield* Effect.logWarning(`Operation ${userOpHash}: its gas's dollars aren't known yet`)
        return { ...cost, usd } satisfies RecordedGas
      })

      const billed = Effect.fn("GasPolicy.billed")(function*(userOpHash: string, usd: number) {
        const hash = userOpHash.toLowerCase()
        return yield* db.transaction((tx) =>
          Effect.gen(function*() {
            const [row] = yield* tx.select().from(userOperations).where(eq(userOperations.hash, hash)).for("update")
            if (row === undefined || row.billedUsd !== null) return null
            yield* tx.update(userOperations).set({ billedUsd: usd, billedAt: yield* DateTime.now })
              .where(eq(userOperations.hash, hash))
            // Its dollars weren't known (ETH's price couldn't be read): the bill is what it cost.
            if (row.costUsd === null && row.status === "included" && row.payer === "sponsored") {
              yield* tx.update(userOperations).set({ costUsd: usd }).where(eq(userOperations.hash, hash))
              yield* book(tx, {
                userId: row.userId as UserId,
                userOpHash: hash,
                payer: "sponsored",
                usd,
                gasUsed: BigInt(0)
              })
            }
            return { recordedUsd: row.costUsd }
          })
        ).pipe(Effect.orDie)
      })

      const laneMonth = Effect.fn("GasPolicy.laneMonth")(function*(userId: UserId, lane: number) {
        const period = periodOf("month", yield* DateTime.now)
        const rows = yield* db.select({ meter: usageEvents.meter, usd: sum(usageEvents.quantity).mapWith(Number) })
          .from(usageEvents)
          .innerJoin(userOperations, eq(userOperations.hash, usageEvents.fact))
          .where(and(
            eq(usageEvents.userId, userId as `user_${string}`),
            eq(usageEvents.period, period),
            inArray(usageEvents.meter, ["gas.sponsoredUsd", "gas.usdcUsd"]),
            eq(userOperations.userId, userId as `user_${string}`),
            eq(userOperations.lane, lane)
          ))
          .groupBy(usageEvents.meter).pipe(Effect.orDie)
        const usdOf = (meter: string) => rows.find((row) => row.meter === meter)?.usd ?? 0
        return new AgentGas({ sponsoredUsd: usdOf("gas.sponsoredUsd"), usdcUsd: usdOf("gas.usdcUsd") })
      })

      // The modes a user may choose: paying in USDC needs Circle here and the plan's `usdc` gas setting.
      const modesOf = Effect.fnUntraced(function*(userId: UserId) {
        const offered = (yield* entitlements.resolve(userId)).entitlements["gas.modes"]
        const usdc = usdcAllowed && Array.isArray(offered) && offered.includes("usdc")
        return usdc ? [...GasModes.literals] : (["sponsoredOnly"] as Array<GasMode>)
      })

      const setting = Effect.fn("GasPolicy.setting")(function*(userId: UserId) {
        const now = yield* DateTime.now
        const mode = yield* modeOf(db, userId).pipe(Effect.orDie)
        return new GasSetting({
          mode,
          modes: yield* modesOf(userId),
          sponsored: {
            usedUsd: yield* entitlements.used(userId, "gas.sponsoredUsd"),
            limitUsd: yield* entitlements.limitOf(userId, "gas.sponsoredUsdPerMonth"),
            resetsAt: nextMonth(now)
          }
        })
      })

      const change = Effect.fn("GasPolicy.change")(function*(userId: UserId, mode: GasMode) {
        const now = yield* DateTime.now
        const from = yield* modeOf(db, userId).pipe(Effect.orDie)
        yield* db.insert(gasSettings).values({ userId: userId as `user_${string}`, mode, updatedAt: now })
          .onConflictDoUpdate({ target: gasSettings.userId, set: { mode, updatedAt: now } }).pipe(Effect.orDie)
        if (from !== mode) {
          yield* analytics.capture(userId, { _tag: "gas_mode_changed", from, to: mode }, {
            id: `${userId}:gas:${DateTime.formatIso(now)}`,
            at: now,
            set: { gas_mode: mode }
          })
        }
        return yield* setting(userId)
      })

      const today = Effect.gen(function*() {
        const [day] = yield* db.select({ usd: gasDays.sponsoredUsd }).from(gasDays)
          .where(eq(gasDays.day, dayOf(yield* DateTime.now))).pipe(Effect.orDie)
        return { sponsoredUsd: day?.usd ?? 0, capUsd: dailyUsd }
      })

      return GasPolicy.of({ decide, maxUsd, mayPayUsdc, release, record, billed, laneMonth, setting, change, today })
    })
  )
}
