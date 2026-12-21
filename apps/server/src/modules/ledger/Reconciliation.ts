import { ChainClient } from "@bluechip/chain/ChainClient"
import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import { assetsOf, readBalances } from "@bluechip/chain/funding/Balances"
import { fundedBucket, usdBucket } from "@bluechip/domain/analytics/Buckets"
import { LiveEvent } from "@bluechip/domain/Events"
import type { Address as AccountAddress, UserId } from "@bluechip/domain/Ids"
import { reconcile } from "@bluechip/domain/ledger/Reconcile"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import { Shares, valueOf } from "@bluechip/domain/market/Units"
import { and, asc, eq, gt, gte, inArray, min, or, sql, sum } from "drizzle-orm"
import * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { typeid } from "typeid-js"
import { type Address, getAddress } from "viem"
import { Database } from "../../platform/db/Database.ts"
import { EventLog } from "../../platform/eventlog/EventLog.ts"
import { events } from "../../platform/eventlog/tables.ts"
import { LiveEvents } from "../../platform/live/LiveEvents.ts"
import {
  count,
  Deposits,
  DepositsValue,
  ReconcileAccounts,
  ReconcileGasInUsdc,
  ReconcileUnexplained,
  record as recordMetric,
  usd
} from "../../platform/telemetry/Metrics.ts"
import { accounts, users } from "../accounts/tables.ts"
import { Analytics } from "../analytics/Analytics.ts"
import { billingPayments } from "../billing/tables.ts"
import { chainEvents, chainWatchCursors } from "../chainwatch/tables.ts"
import { transfers } from "../funding/tables.ts"
import { toTransfer } from "../funding/Transfers.ts"
import { MarketPrices } from "../market/MarketPrices.ts"
import { AccountBalances } from "../portfolio/AccountBalances.ts"
import { userOperations } from "../sending/tables.ts"
import { trades } from "../trading/tables.ts"
import { Ledger } from "./Ledger.ts"
import { ledgerAdjustments, lots, reconciliationCursors } from "./tables.ts"

// Accounts a check reads at once: one Multicall of their balances, and their ledgers in a handful of queries.
const PAGE = 200

const zero = BigInt(0)
const one = BigInt(1)

// The balances are read at the chain watch's cursors, which its sweep moves to a few blocks behind the head of the
// time it ran: what settled since a minute before that may be past the block read, so it's left for the next check.
const SETTLED_WINDOW = { minutes: 1 }

// A new account's first check isn't an opening: its deposits are in the event log from the start.
const NEW_ACCOUNT = { hours: 1 }

interface Deposit {
  readonly amount: bigint
  readonly from: Address
  readonly txHash: string
  /** Its block's time. */
  readonly at: DateTime.Utc
}

/**
 * Reconciliation: each account's balances on chain (USDC and every stock) against what its ledger expects. USDC the
 * chain watch saw arrive from outside (`DepositReceived`) is recorded as a deposit (and tells its owner); any other difference becomes a flagged
 * ledger adjustment (a stock at the market price) and a `balanceUnexplained` notification. An account with a trade or
 * withdrawal on its way, or a deposit past the block its balances were read at, is left for the next round.
 */
export class Reconciliation extends Context.Service<Reconciliation, {
  /** Checks every account (or one user's); returns how many were checked and how many left for the next round. */
  readonly check: (options?: { readonly userId?: UserId | undefined }) => Effect.Effect<{
    readonly checked: number
    readonly skipped: number
  }>
}>()("@bluechip/server/Reconciliation") {
  static readonly layer = Layer.effect(
    Reconciliation,
    Effect.gen(function*() {
      const db = yield* Database
      const chain = yield* ChainClient
      const deployment = yield* ChainDeployment
      const assets = assetsOf(deployment)
      const market = yield* MarketPrices
      const ledger = yield* Ledger
      const analytics = yield* Analytics
      const live = yield* LiveEvents
      const eventLog = yield* EventLog
      const balances = yield* AccountBalances
      // Without the chain watch, its cursors say nothing about this chain: balances are read at the head.
      const watching = yield* Config.Boolean("CHAIN_WATCH_ENABLED").pipe(Config.withDefault(true))

      // The deposits told to analytics: each with whether it was the first, and the first one also as `first_funded`,
      // with what the person has put in overall as a range.
      const tellDeposits = Effect.fnUntraced(function*(
        userId: UserId,
        added: ReadonlyArray<typeof transfers.$inferSelect>
      ) {
        const [deposits, [user]] = yield* Effect.all([
          db.select({ id: transfers.id, amount: transfers.amount }).from(transfers)
            .where(and(eq(transfers.userId, userId as `user_${string}`), eq(transfers.kind, "deposit")))
            .orderBy(transfers.createdAt, transfers.id),
          db.select({ createdAt: users.createdAt }).from(users).where(eq(users.id, userId as `user_${string}`))
        ]).pipe(Effect.orDie)
        const total = usd(deposits.reduce((sum, deposit) => sum + deposit.amount, BigInt(0)))
        const set = { has_funded: true, funded_bucket: fundedBucket(total) }

        for (const row of added) {
          const dollars = usd(row.amount)
          const isFirst = deposits[0]?.id === row.id
          const fact = { id: row.id, at: row.createdAt, set }
          yield* analytics.capture(userId, {
            _tag: "deposit_detected",
            usd: dollars,
            usd_bucket: usdBucket(dollars),
            is_first: isFirst
          }, isFirst ? { ...fact, setOnce: { first_funded_at: DateTime.formatIso(row.createdAt) } } : fact)
          if (isFirst && user !== undefined) {
            yield* analytics.capture(userId, {
              _tag: "first_funded",
              usd_bucket: usdBucket(dollars),
              hours_since_signup: Math.max(
                0,
                (DateTime.toEpochMillis(row.createdAt) - DateTime.toEpochMillis(user.createdAt)) / 3_600_000
              )
            }, fact)
          }
        }
      })

      type Owner = {
        readonly userId: `user_${string}`
        readonly address: string
        readonly createdAt: DateTime.Utc
        readonly cursor: bigint | null
      }

      // One page of accounts: their balances in one read of the chain, against their ledgers.
      const checkPage = Effect.fnUntraced(function*(owners: ReadonlyArray<Owner>, startedAt: DateTime.Utc) {
        // A deposit booked from a block a reorganisation orphaned isn't in the account: unbooked, before the ledger is
        // read, so it isn't taken for money gone missing. Seen again in the replacing block, it's booked again.
        const reverted = yield* db.select({ txHash: sql<string>`${events.payload}->>'txHash'` }).from(events).where(and(
          inArray(events.userId, owners.map((owner) => owner.userId)),
          eq(events.type, "ChainFactReverted")
        )).pipe(Effect.orDie)
        if (reverted.length > 0) {
          yield* db.update(transfers).set({ status: "failed" }).where(and(
            inArray(transfers.userId, owners.map((owner) => owner.userId)),
            eq(transfers.kind, "deposit"),
            eq(transfers.status, "confirmed"),
            inArray(sql`lower(${transfers.txHash})`, reverted.map((row) => row.txHash.toLowerCase())),
            sql`not exists (select 1 from ${chainEvents} where ${chainEvents.userId} = ${transfers.userId}
              and ${chainEvents.kind} = 'transfer' and ${chainEvents.txHash} = lower(${transfers.txHash}))`
          )).pipe(Effect.orDie)
        }

        // The chain first, then the ledger: a fill the chain shows is in the ledger by now, or still on its way. The
        // balances are read where the chain watch has seen everything (its cursors), so a deposit it hasn't written
        // yet is never taken for money it can't explain.
        const [watched] = watching
          ? yield* db.select({
            blockNumber: min(chainWatchCursors.blockNumber),
            updatedAt: min(chainWatchCursors.updatedAt)
          }).from(chainWatchCursors).pipe(Effect.orDie)
          : []
        const head = yield* chain.use("read the head", (client) => client.getBlockNumber()).pipe(Effect.orDie)
        const through = watched?.blockNumber ?? null
        const onchain = yield* readBalances(
          chain,
          owners.map((owner) => owner.address as Address),
          { blockNumber: through !== null && through <= head ? through : undefined }
        ).pipe(Effect.orDie)
        const block = onchain.blockNumber
        const prices = yield* market.prices
        const ids = owners.map((owner) => owner.userId)

        const recent = DateTime.subtract(startedAt, { hours: 1 })
        // Settled after the block read: the chain doesn't show it yet, the ledger does. Read at the head, that's only
        // what settles during this check.
        const readAt = watched?.updatedAt ?? null
        const settledSince = readAt !== null && through !== null && through <= head
          ? DateTime.subtract(DateTime.min(readAt, startedAt), SETTLED_WINDOW)
          : startedAt
        const moving = yield* db.selectDistinct({ userId: trades.userId }).from(trades).where(and(
          inArray(trades.userId, ids),
          or(
            and(inArray(trades.status, ["sending", "confirming"]), gt(trades.createdAt, recent)),
            gte(trades.settledAt, settledSince)
          )
        )).union(
          db.selectDistinct({ userId: transfers.userId }).from(transfers).where(and(
            inArray(transfers.userId, ids),
            or(
              and(eq(transfers.status, "pending"), gt(transfers.createdAt, recent)),
              gte(transfers.settledAt, settledSince)
            )
          ))
        ).union(
          db.selectDistinct({ userId: billingPayments.userId }).from(billingPayments).where(and(
            inArray(billingPayments.userId, ids),
            or(
              and(eq(billingPayments.status, "pending"), gt(billingPayments.createdAt, recent)),
              gte(billingPayments.paidAt, settledSince)
            )
          ))
        ).union(
          // Any operation of the account in a block past the one read: its fills, payment or gas aren't in the balances.
          db.selectDistinct({ userId: userOperations.userId }).from(userOperations).where(and(
            inArray(userOperations.userId, ids),
            gt(userOperations.blockNumber, block)
          ))
        ).pipe(Effect.orDie)
        const skipped = new Set(moving.map((row) => row.userId))
        const ready = owners.filter((owner) => !skipped.has(owner.userId))

        const ledgered = new Map<string, Map<string, bigint>>()
        const add = (userId: string, asset: string, amount: bigint) => {
          const expected = ledgered.get(userId) ?? new Map<string, bigint>()
          expected.set(asset, (expected.get(asset) ?? zero) + amount)
          ledgered.set(userId, expected)
        }
        const readyIds = ready.map((owner) => owner.userId)
        if (readyIds.length > 0) {
          const filled = yield* db.select({
            userId: trades.userId,
            side: trades.side,
            usdc: sum(trades.usdc),
            bluechipFee: sum(trades.bluechipFee)
          })
            .from(trades).where(and(inArray(trades.userId, readyIds), eq(trades.status, "filled")))
            .groupBy(trades.userId, trades.side).pipe(Effect.orDie)
          for (const row of filled) {
            add(row.userId, "USDC", (row.side === "sell" ? one : -one) * BigInt(row.usdc ?? 0))
            // What each trade paid bluechip left the account on top of its fill.
            add(row.userId, "USDC", -BigInt(row.bluechipFee ?? 0))
          }

          const moved = yield* db.select({
            userId: transfers.userId,
            kind: transfers.kind,
            amount: sum(transfers.amount)
          })
            .from(transfers).where(and(
              inArray(transfers.userId, readyIds),
              eq(transfers.status, "confirmed"),
              eq(transfers.asset, "USDC")
            ))
            .groupBy(transfers.userId, transfers.kind).pipe(Effect.orDie)
          for (const row of moved) {
            add(row.userId, "USDC", (row.kind === "deposit" ? one : -one) * BigInt(row.amount ?? 0))
          }

          const adjusted = yield* db.select({
            userId: ledgerAdjustments.userId,
            amount: sum(ledgerAdjustments.amount)
          })
            .from(ledgerAdjustments).where(and(
              inArray(ledgerAdjustments.userId, readyIds),
              eq(ledgerAdjustments.asset, "USDC")
            ))
            .groupBy(ledgerAdjustments.userId).pipe(Effect.orDie)
          for (const row of adjusted) {
            add(row.userId, "USDC", BigInt(row.amount ?? 0))
          }

          // Plans paid for: their USDC went to the treasury.
          const paidFor = yield* db.select({ userId: billingPayments.userId, amount: sum(billingPayments.amount) })
            .from(billingPayments).where(and(
              inArray(billingPayments.userId, readyIds),
              eq(billingPayments.status, "paid")
            ))
            .groupBy(billingPayments.userId).pipe(Effect.orDie)
          for (const row of paidFor) {
            add(row.userId, "USDC", -BigInt(row.amount ?? 0))
          }

          // Gas Circle's paymaster took in USDC: no trade's, so the fills don't carry it. Its dollars are the USDC it
          // took (6 decimals, recorded by `GasPolicy.record`).
          const gasPaid = yield* db.select({
            userId: userOperations.userId,
            usdc: sql<string>`coalesce(sum(round(${userOperations.costUsd} * 1000000)), 0)`
          }).from(userOperations).where(and(
            inArray(userOperations.userId, readyIds),
            eq(userOperations.payer, "usdc"),
            eq(userOperations.status, "included")
          )).groupBy(userOperations.userId).pipe(Effect.orDie)
          for (const row of gasPaid) {
            const usdc = BigInt(row.usdc)
            if (usdc === zero) continue
            add(row.userId, "USDC", -usdc)
            yield* count(ReconcileGasInUsdc, {})
          }

          const held = yield* db.select({ userId: lots.userId, symbol: lots.symbol, shares: sum(lots.remaining) })
            .from(lots).where(and(inArray(lots.userId, readyIds), gt(lots.remaining, zero)))
            .groupBy(lots.userId, lots.symbol).pipe(Effect.orDie)
          for (const row of held) add(row.userId, row.symbol, BigInt(row.shares ?? 0))
        }

        // Deposits the chain watch saw (`DepositReceived`) and the ledger doesn't hold yet. One that landed after the
        // block read (its socket delivers ahead of its cursors) leaves its account for the next round: booked now, the
        // ledger would hold money the balances read don't, and the difference would read as money gone.
        const deposits = new Map<string, Array<Deposit>>()
        const ahead = new Set<string>()
        if (readyIds.length > 0) {
          const [seen, recorded, standing] = yield* Effect.all([
            db.select({ userId: events.userId, payload: events.payload }).from(events)
              .where(and(inArray(events.userId, readyIds), eq(events.type, "DepositReceived"))),
            db.select({ txHash: transfers.txHash }).from(transfers)
              .where(and(
                inArray(transfers.userId, readyIds),
                eq(transfers.kind, "deposit"),
                eq(transfers.status, "confirmed")
              )),
            // What the chain still shows: a reorganisation deletes an orphaned transfer's row.
            db.select({ txHash: chainEvents.txHash, blockNumber: chainEvents.blockNumber, at: chainEvents.at })
              .from(chainEvents)
              .where(and(inArray(chainEvents.userId, readyIds), eq(chainEvents.kind, "transfer")))
          ]).pipe(Effect.orDie)
          const known = new Set(recorded.map((row) => row.txHash?.toLowerCase()))
          const onChain = new Map(standing.map((row) => [row.txHash.toLowerCase(), row]))
          for (const row of seen) {
            const event = row.payload
            if (event._tag !== "DepositReceived" || row.userId === null) continue
            if (known.has(event.txHash.toLowerCase()) || event.from === undefined) continue
            const landed = onChain.get(event.txHash.toLowerCase())
            if (landed === undefined) continue
            if (landed.blockNumber > block) {
              ahead.add(row.userId)
              continue
            }
            deposits.set(row.userId, [
              ...(deposits.get(row.userId) ?? []),
              { amount: event.amount, from: event.from as Address, txHash: event.txHash, at: landed.at }
            ])
          }
        }
        const isOpening = (owner: (typeof owners)[number]) =>
          owner.cursor === null && DateTime.isLessThan(owner.createdAt, DateTime.subtract(startedAt, NEW_ACCOUNT))

        const checking = ready.filter((owner) => !ahead.has(owner.userId))
        let unpriced = 0
        for (const owner of checking) {
          const userId = owner.userId as UserId
          const address = owner.address as Address
          const held = onchain.balances.get(address)!
          // Proceeds of a sale reach the account in a USDC transfer too.
          const tradeTxs = new Set(
            (yield* db.select({ txHash: trades.txHash }).from(trades)
              .where(and(eq(trades.userId, owner.userId), eq(trades.status, "filled"))).pipe(Effect.orDie))
              .map((trade) => trade.txHash?.toLowerCase())
          )

          const result = reconcile({
            opening: isOpening(owner),
            expected: ledgered.get(owner.userId) ?? new Map(),
            onchain: new Map(assets.map((asset, index) => [asset.symbol, held[index] ?? zero])),
            deposits: (deposits.get(owner.userId) ?? []).filter((log) => !tradeTxs.has(log.txHash.toLowerCase()))
          })

          // A stock moved in or out is booked at its price, never at nothing (a gain or loss of its whole value): without
          // one, the account waits for the next round.
          if (
            result.adjustments.some((adjustment) =>
              adjustment.asset !== "USDC" && !prices.has(adjustment.asset as StockSymbol)
            )
          ) {
            unpriced++
            continue
          }

          const now = yield* DateTime.now
          const { adjustmentRows, transferRows } = yield* db.transaction((tx) =>
            Effect.gen(function*() {
              const transferRows = []
              for (const deposit of result.deposits) {
                const [seen] = yield* tx.select({ id: transfers.id, status: transfers.status }).from(transfers)
                  .where(and(
                    eq(transfers.userId, owner.userId),
                    eq(transfers.kind, "deposit"),
                    sql`lower(${transfers.txHash}) = ${deposit.txHash.toLowerCase()}`
                  ))
                // Unbooked when a reorganisation orphaned it, and included again since: booked again.
                if (seen?.status === "failed") {
                  yield* tx.update(transfers).set({ status: "confirmed", settledAt: deposit.at }).where(
                    eq(transfers.id, seen.id)
                  )
                }
                if (seen !== undefined) continue
                const [row] = yield* tx.insert(transfers).values({
                  id: typeid("transfer").toString() as `transfer_${string}`,
                  userId: owner.userId,
                  kind: "deposit",
                  asset: "USDC",
                  amount: deposit.amount,
                  from: getAddress(deposit.from),
                  to: getAddress(address),
                  status: "confirmed",
                  txHash: deposit.txHash,
                  createdAt: now,
                  // When it arrived, so the value chart counts it as put in from then.
                  settledAt: deposit.at
                }).returning()
                // Told from the chain watch's `DepositReceived`, which this booking follows.
                transferRows.push(row!)
              }

              const adjustmentRows = result.adjustments.length === 0 ?
                [] :
                yield* tx.insert(ledgerAdjustments).values(
                  result.adjustments.map((adjustment) => {
                    const price = adjustment.asset === "USDC"
                      ? undefined
                      : prices.get(adjustment.asset as StockSymbol)
                    const size = adjustment.amount < zero ? -adjustment.amount : adjustment.amount
                    const value = price === undefined ? size : valueOf(Shares.make(size), price.price)
                    return {
                      id: typeid("adjustment").toString() as `adjustment_${string}`,
                      userId: owner.userId,
                      asset: adjustment.asset,
                      reason: adjustment.reason,
                      amount: adjustment.amount,
                      price: price?.price ?? null,
                      value: adjustment.amount < zero ? -value : value,
                      blockNumber: block,
                      at: now
                    }
                  })
                ).returning()
              // Each booked difference is an event, which its notification is made from.
              const expected = ledgered.get(owner.userId) ?? new Map<string, bigint>()
              const onchainOf = new Map(assets.map((asset, index) => [asset.symbol, held[index] ?? zero]))
              for (const row of adjustmentRows) {
                yield* eventLog.append(tx, {
                  _tag: "BalanceUnexplained",
                  asset: row.asset as never,
                  onChain: onchainOf.get(row.asset) ?? zero,
                  ledger: expected.get(row.asset) ?? zero,
                  adjustmentId: row.id,
                  reason: row.reason,
                  amount: row.amount
                }, { userId, account: owner.address as AccountAddress })
              }

              yield* tx.insert(reconciliationCursors).values({
                userId: owner.userId,
                blockNumber: block,
                checkedAt: now
              })
                .onConflictDoUpdate({
                  target: reconciliationCursors.userId,
                  set: { blockNumber: block, checkedAt: now }
                })
              return { adjustmentRows, transferRows }
            })
          ).pipe(Effect.orDie)

          for (const symbol of new Set(adjustmentRows.map((row) => row.asset))) {
            if (symbol !== "USDC") yield* ledger.rebuild(userId, symbol)
          }
          if (transferRows.length === 0 && adjustmentRows.length === 0) continue
          if (adjustmentRows.length > 0) yield* eventLog.wake

          for (const row of transferRows) {
            yield* count(Deposits, { network: chain.network })
            yield* recordMetric(DepositsValue, usd(row.amount), { network: chain.network })
          }
          if (transferRows.length > 0) yield* tellDeposits(userId, transferRows)
          for (const row of adjustmentRows) {
            yield* count(ReconcileUnexplained, { asset: row.asset === "USDC" ? "usdc" : "stock" })
          }

          yield* balances.invalidate(address)
          for (const row of transferRows) {
            yield* live.publish(LiveEvent.cases.TransferUpdated.make({ transfer: toTransfer(row) }), userId)
          }
          yield* live.publish(LiveEvent.cases.PortfolioChanged.make({}), userId)
        }

        return { checked: checking.length - unpriced, skipped: owners.length - checking.length + unpriced }
      })

      const check = Effect.fn("Reconciliation.check")(
        function*(options: { readonly userId?: UserId | undefined } = {}) {
          const startedAt = yield* DateTime.now
          let checked = 0
          let skipped = 0
          let after: `user_${string}` | undefined
          for (;;) {
            const owners = yield* db.select({
              userId: accounts.userId,
              address: accounts.address,
              createdAt: users.createdAt,
              cursor: reconciliationCursors.blockNumber
            }).from(accounts)
              .innerJoin(users, eq(users.id, accounts.userId))
              .leftJoin(reconciliationCursors, eq(reconciliationCursors.userId, accounts.userId))
              .where(and(
                options.userId === undefined ? undefined : eq(accounts.userId, options.userId as `user_${string}`),
                after === undefined ? undefined : gt(accounts.userId, after)
              ))
              .orderBy(asc(accounts.userId))
              .limit(PAGE)
              .pipe(Effect.orDie)
            if (owners.length === 0) break
            const page = yield* checkPage(owners, startedAt)
            checked += page.checked
            skipped += page.skipped
            if (owners.length < PAGE) break
            after = owners[owners.length - 1]!.userId
          }
          yield* recordMetric(ReconcileAccounts, checked, { outcome: "checked" })
          yield* recordMetric(ReconcileAccounts, skipped, { outcome: "deferred" })
          return { checked, skipped }
        }
      )

      return Reconciliation.of({ check })
    })
  )
}
