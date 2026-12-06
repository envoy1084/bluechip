// The chain watch: a `control` singleton holding one WebSocket connection to the node (`BASE_WS_URL`) with two kinds of
// `logs` subscriptions, so bluechip never follows every block:
// 1. USDC into the accounts: `Transfer` with the accounts' addresses as its recipient topic, `CHUNK_SIZE` a
//    subscription (Alchemy took 20,000 in one filter when measured; more subscriptions are cheap).
// 2. `RecoveryDelayPolicy`'s every event.
// Each log is written once through `ChainFacts` (a removed one reverts its fact). A session subscribes first, then
// backfills each stream from its cursor to the head with `eth_getLogs` over HTTP, so a reconnect misses nothing;
// duplicates fall to the facts' unique key. New accounts join within seconds: their chunk is subscribed again and
// their recent blocks backfilled.
import { ChainClient } from "@bluechip/chain/ChainClient"
import { currentContracts } from "@bluechip/chain/Deployment"
import { recoveryDelayPolicyAbi } from "@bluechip/chain/policies/Deployed"
import { fromRaw } from "@bluechip/chain/Units"
import type { Address } from "@bluechip/domain/Ids"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import { asc, gte } from "drizzle-orm"
import * as Arr from "effect/Array"
import * as Cause from "effect/Cause"
import * as Singleton from "effect/cluster/Singleton"
import * as Config from "effect/Config"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as Queue from "effect/Queue"
import * as Schedule from "effect/Schedule"
import * as Schema from "effect/Schema"
import {
  decodeEventLog,
  encodeEventTopics,
  getAddress,
  type Hex,
  type Log,
  pad,
  parseAbiItem,
  toEventSelector
} from "viem"
import { Database } from "../../platform/db/Database.ts"
import { ChainWatchLag, ChainWatchReconnects, count, record } from "../../platform/telemetry/Metrics.ts"
import { accounts } from "../accounts/tables.ts"
import { ChainFacts, type Landing } from "./ChainFacts.ts"
import * as LogSocket from "./LogSocket.ts"
import { chainWatchCursors } from "./tables.ts"

/** The singleton's name. */
export const CHAIN_WATCH = "chainwatch.watch"

const transferEvent = parseAbiItem("event Transfer(address indexed from, address indexed to, uint256 value)")
const TRANSFER = toEventSelector(transferEvent)
const RECOVERY_TOPICS = (["RecoveryRequested", "RecoveryCancelled", "RecoveryUsed"] as const).map((eventName) =>
  encodeEventTopics({ abi: recoveryDelayPolicyAbi, eventName })[0]!
)
const RECOVERY_KIND = { RecoveryRequested: "requested", RecoveryCancelled: "cancelled", RecoveryUsed: "used" } as const

// Providers cap a log query's range (Base makes a block every 2 seconds) and its size: halved on refusal.
const LOG_RANGE = BigInt(2_000)
const LOG_ADDRESSES = 1_000
// A new account's deposits may land before the watch knows it: this many blocks (about 10 minutes) are read again.
const NEW_ACCOUNT_BLOCKS = BigInt(300)
// How far back each look for new accounts reaches before the newest one seen.
const ACCOUNT_OVERLAP = Duration.minutes(10)
// Logs of the last blocks may still be on their way when the head is read: the cursor stays this far behind it.
const CURSOR_MARGIN = BigInt(5)

const one = BigInt(1)
const zero = BigInt(0)

type Stream = "usdcIn" | "recovery"

/** The watch's settings. */
const settings = Effect.gen(function*() {
  const chain = yield* ChainClient
  return {
    url: yield* Config.String("BASE_WS_URL").pipe(Config.withDefault(chain.rpcUrl.replace(/^http/, "ws"))),
    chunkSize: yield* Config.Int("CHUNK_SIZE").pipe(Config.withDefault(5_000)),
    // How often the sweep reads the blocks since its cursors over HTTP: the socket delivers logs as they land, so this
    // only catches one it dropped. Every read costs RPC credits whether anything moved or not.
    sweepEvery: yield* Config.Duration("CHAIN_WATCH_SWEEP").pipe(Config.withDefault("5 minutes")),
    // Accounts made before this aren't watched: every account by default. A test watching a database other tests
    // share sets it to when it started, so it watches its own accounts, not everyone's.
    accountsSince: yield* Config.schema(Schema.DateTimeUtcFromString, "CHAIN_WATCH_ACCOUNTS_SINCE").pipe(
      Config.withDefault(DateTime.makeUnsafe(0))
    )
  }
})

const landingOf = (log: Log<bigint, number, false>): Landing => ({
  blockNumber: log.blockNumber,
  blockHash: log.blockHash,
  txHash: log.transactionHash,
  logIndex: log.logIndex
})

const byPosition = (a: Log<bigint, number, false>, b: Log<bigint, number, false>) =>
  a.blockNumber === b.blockNumber ? a.logIndex - b.logIndex : a.blockNumber < b.blockNumber ? -1 : 1

/** One connection's life: subscribe, backfill, then handle logs until it drops. */
const session = Effect.gen(function*() {
  const db = yield* Database
  const chain = yield* ChainClient
  const facts = yield* ChainFacts
  const { accountsSince, chunkSize, sweepEvery, url } = yield* settings
  const { usdc } = chain.deployment
  const policy = currentContracts(chain.deployment).recoveryDelayPolicy
  // Every listed stock's token: its transfers into and out of the accounts.
  const symbolOfToken = new Map(
    chain.deployment.stocks.map((stock) => [stock.token.toLowerCase(), stock.symbol as StockSymbol])
  )
  const stockTokens = chain.deployment.stocks.map((stock) => stock.token)
  // The accounts, and the chunks their subscriptions cover.
  const known = new Set<string>()
  const chunks: Array<{ addresses: Array<Hex>; subscriptions: ReadonlyArray<string> }> = []

  const socket = yield* LogSocket.open(url)
  const head = chain.use("read the head", (client) => client.getBlockNumber({ cacheTime: 0 }))

  const handle = Effect.fnUntraced(function*(log: Log<bigint, number, false>) {
    const landing = landingOf(log)
    if (log.address.toLowerCase() === usdc.toLowerCase()) {
      const { args } = decodeEventLog({ abi: [transferEvent], data: log.data, topics: log.topics })
      const to = getAddress(args.to) as Address
      if (log.removed) return yield* facts.revert(landing, to)
      return yield* facts.transferIn({
        ...landing,
        from: args.from as Address,
        to,
        amount: fromRaw(chain.deployment, "USDC", args.value, "down")
      })
    }
    const symbol = symbolOfToken.get(log.address.toLowerCase())
    if (symbol !== undefined) {
      const { args } = decodeEventLog({ abi: [transferEvent], data: log.data, topics: log.topics })
      const sides = [[args.to, "in", args.from], [args.from, "out", args.to]] as const
      let recorded = false
      for (const [account, direction, counterparty] of sides) {
        if (!known.has(account.toLowerCase())) continue
        const at = getAddress(account) as Address
        const written = log.removed ?
          yield* facts.revert(landing, at) :
          yield* facts.stockTransfer({
            ...landing,
            symbol,
            direction,
            account: at,
            counterparty: getAddress(counterparty) as Address,
            amount: fromRaw(chain.deployment, symbol, args.value, "down")
          })
        recorded = recorded || written
      }
      return recorded
    }
    if (log.address.toLowerCase() !== policy.toLowerCase()) return false
    const decoded = decodeEventLog({ abi: recoveryDelayPolicyAbi, data: log.data, topics: log.topics })
    if (!(decoded.eventName in RECOVERY_KIND)) return false
    const { account, callHash } = decoded.args as { readonly account: Hex; readonly callHash: Hex }
    if (log.removed) return yield* facts.revert(landing, getAddress(account) as Address)
    return yield* facts.recovery({
      ...landing,
      kind: RECOVERY_KIND[decoded.eventName as keyof typeof RECOVERY_KIND],
      account: getAddress(account) as Address,
      callHash
    })
  })

  // Every log in `from`..`to` of a filter, its range halved when the provider refuses it.
  const readLogs = Effect.fnUntraced(function*<L, E>(
    read: (from: bigint, to: bigint) => Effect.Effect<ReadonlyArray<L>, E>,
    from: bigint,
    to: bigint
  ) {
    const found: Array<L> = []
    let size = LOG_RANGE
    for (let start = from; start <= to;) {
      const end = start + size - one < to ? start + size - one : to
      const exit = yield* Effect.exit(read(start, end))
      if (Exit.isFailure(exit)) {
        if (size === one) return yield* Effect.failCause(exit.cause)
        size = size / BigInt(2)
        continue
      }
      found.push(...exit.value)
      start = end + one
    }
    return found
  })

  const backfill = Effect.fnUntraced(function*(
    stream: Stream,
    from: bigint,
    to: bigint,
    addresses: ReadonlyArray<Hex>
  ) {
    if (from > to) return
    const logs: Array<Log<bigint, number, false>> = []
    if (stream === "recovery") {
      logs.push(
        ...yield* readLogs(
          (fromBlock, toBlock) =>
            chain.use(
              "read the recovery policy's logs",
              (client) => client.getLogs({ address: policy, fromBlock, toBlock })
            ),
          from,
          to
        )
      )
    } else {
      for (const chunk of Arr.chunksOf(addresses, LOG_ADDRESSES)) {
        // Into the accounts, USDC and stocks in one read (`handle` tells them apart by token), then stocks out of them.
        logs.push(
          ...yield* readLogs(
            (fromBlock, toBlock) =>
              chain.use(
                "read transfers in",
                (client) =>
                  client.getLogs({
                    address: [usdc, ...stockTokens],
                    event: transferEvent,
                    args: { to: [...chunk] },
                    fromBlock,
                    toBlock
                  })
              ),
            from,
            to
          )
        )
        logs.push(
          ...yield* readLogs(
            (fromBlock, toBlock) =>
              chain.use(
                "read stock transfers out",
                (client) =>
                  client.getLogs({
                    address: stockTokens,
                    event: transferEvent,
                    args: { from: [...chunk] },
                    fromBlock,
                    toBlock
                  })
              ),
            from,
            to
          )
        )
      }
    }
    for (const log of logs.sort(byPosition)) yield* handle(log)
  })

  const moveCursors = Effect.fnUntraced(function*(blockNumber: bigint) {
    const now = yield* DateTime.now
    for (const stream of ["usdcIn", "recovery"] as const) {
      yield* db.insert(chainWatchCursors).values({ stream, blockNumber, updatedAt: now })
        .onConflictDoUpdate({ target: chainWatchCursors.stream, set: { blockNumber, updatedAt: now } })
        .pipe(Effect.orDie)
    }
  })

  // The first look reaches back `ACCOUNT_OVERLAP` from here: to `accountsSince`.
  let seenUntil = DateTime.addDuration(accountsSince, ACCOUNT_OVERLAP)
  // A chunk's subscriptions: USDC into its accounts, and the stocks into and out of them.
  const subscribeChunk = (addresses: ReadonlyArray<Hex>) => {
    const topics = addresses.map((address) => pad(address.toLowerCase() as Hex, { size: 32 }))
    return Effect.all([
      socket.subscribe({ address: usdc, topics: [TRANSFER, null, topics] }),
      socket.subscribe({ address: stockTokens, topics: [TRANSFER, null, topics] }),
      socket.subscribe({ address: stockTokens, topics: [TRANSFER, topics, null] })
    ])
  }

  // Accounts made since the last look, added to the last chunk with room (subscribed again) or a new one. Each look
  // reaches back `ACCOUNT_OVERLAP` before the newest account seen, and never past now: runners' clocks differ, so an
  // account can be written with an earlier time than one already seen, or a later one than now.
  const newAccounts = Effect.gen(function*() {
    const since = DateTime.subtractDuration(seenUntil, ACCOUNT_OVERLAP)
    const rows = yield* db.select({ address: accounts.address, createdAt: accounts.createdAt }).from(accounts)
      .where(gte(accounts.createdAt, since)).orderBy(asc(accounts.createdAt)).pipe(Effect.orDie)
    const added = rows.map((row) => row.address.toLowerCase() as Hex).filter((address) => !known.has(address))
    const now = yield* DateTime.now
    if (rows.length > 0) seenUntil = DateTime.min(rows[rows.length - 1]!.createdAt, now)
    for (const address of added) known.add(address)
    return added
  })

  const join = Effect.fnUntraced(function*(added: ReadonlyArray<Hex>) {
    for (const address of added) {
      const last = chunks[chunks.length - 1]
      if (last === undefined || last.addresses.length >= chunkSize) {
        chunks.push({ addresses: [address], subscriptions: yield* subscribeChunk([address]) })
        continue
      }
      const previous = last.subscriptions
      last.addresses.push(address)
      last.subscriptions = yield* subscribeChunk(last.addresses)
      for (const subscription of previous) yield* socket.unsubscribe(subscription)
    }
  })

  // Subscribe first, then backfill: nothing between the cursor and the subscription is missed.
  const first = yield* newAccounts
  for (const chunk of Arr.chunksOf(first, chunkSize)) {
    chunks.push({ addresses: [...chunk], subscriptions: yield* subscribeChunk(chunk) })
  }
  yield* socket.subscribe({ address: policy, topics: [RECOVERY_TOPICS] })

  const top = yield* head
  const cursors = new Map(
    (yield* db.select().from(chainWatchCursors).pipe(Effect.orDie)).map((row) => [row.stream, row.blockNumber])
  )
  for (const stream of ["usdcIn", "recovery"] as const) {
    const cursor = cursors.get(stream)
    // The first session ever starts at the head: bluechip records no history from before it watched.
    if (cursor !== undefined) yield* backfill(stream, cursor + one, top, first)
  }
  yield* moveCursors(top)

  yield* Effect.gen(function*() {
    const added = yield* newAccounts
    if (added.length === 0) return
    yield* join(added)
    const now = yield* head
    yield* backfill("usdcIn", now > NEW_ACCOUNT_BLOCKS ? now - NEW_ACCOUNT_BLOCKS : zero, now, added)
  }).pipe(Effect.repeat(Schedule.spaced("5 seconds")), Effect.forkScoped)

  // The heartbeat: how far behind the watch is, and its cursors moved up over blocks an `eth_getLogs` sweep has read,
  // never over what the socket alone delivered (a log it brings late would otherwise fall behind the cursor).
  yield* Effect.gen(function*() {
    const now = yield* head
    const rows = yield* db.select().from(chainWatchCursors).pipe(Effect.orDie)
    const cursorOf = (stream: Stream) => rows.find((row) => row.stream === stream)?.blockNumber
    yield* record(ChainWatchLag, Number(now - (cursorOf("usdcIn") ?? now)), {})
    if (now < CURSOR_MARGIN) return

    const to = now - CURSOR_MARGIN
    for (const stream of ["usdcIn", "recovery"] as const) {
      const cursor = cursorOf(stream)
      if (cursor !== undefined) yield* backfill(stream, cursor + one, to, [...known] as Array<Hex>)
    }
    yield* moveCursors(to)
  }).pipe(
    Effect.catchCause((cause) =>
      Cause.hasInterruptsOnly(cause) ?
        Effect.failCause(cause) :
        Effect.logWarning("The chain watch's sweep failed; its cursors stay where they were", cause)
    ),
    Effect.repeat(Schedule.spaced(sweepEvery)),
    Effect.forkScoped
  )

  return yield* Effect.forever(Effect.gen(function*() {
    const delivery = yield* Queue.take(socket.deliveries)
    yield* handle(delivery.log)
  }))
})

/**
 * Watches the chain until interrupted: a dropped connection or a failed step ends the session, and after a pause a new
 * one reconnects and backfills.
 */
export const watch = Effect.forever(
  Effect.scoped(session).pipe(
    Effect.catchCause((cause) =>
      Cause.hasInterruptsOnly(cause) ? Effect.failCause(cause) : Effect.gen(function*() {
        yield* Effect.logWarning("The chain watch's connection dropped; reconnecting", cause)
        yield* count(ChainWatchReconnects, {})
        yield* Effect.sleep("2 seconds")
      })
    )
  )
)

/** The watch as a `control` singleton; off with `CHAIN_WATCH_ENABLED=false`. */
export const ChainWatchLive = Layer.unwrap(Effect.gen(function*() {
  const enabled = yield* Config.Boolean("CHAIN_WATCH_ENABLED").pipe(Config.withDefault(true))
  if (!enabled) return Layer.empty
  return Singleton.make(CHAIN_WATCH, watch, { shardGroup: "singletons" })
}))
