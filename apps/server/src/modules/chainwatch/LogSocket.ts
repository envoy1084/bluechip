// One WebSocket connection to a node (Alchemy's `wss://`, Anvil's `ws://` on the devnet) carrying `logs`
// subscriptions: JSON-RPC requests answered by id, and every subscription's logs on one queue, in the order the node
// sent them. The queue fails when the connection drops, which ends the watch's session: it reconnects and backfills.
import * as Cause from "effect/Cause"
import * as Data from "effect/Data"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Queue from "effect/Queue"
import type * as Scope from "effect/Scope"
import type { Hex, Log } from "viem"

/** The connection failed, dropped, or the node refused a request. */
export class LogSocketError extends Data.TaggedError("LogSocketError")<{
  readonly operation: string
  readonly cause: unknown
}> {}

/** A `logs` subscription's filter. */
export interface LogFilter {
  readonly address: Hex | ReadonlyArray<Hex>
  readonly topics: ReadonlyArray<Hex | ReadonlyArray<Hex> | null>
}

/** A log one of the subscriptions delivered; `removed` when a reorganisation took it back. */
export interface Delivery {
  readonly subscription: string
  readonly log: Log<bigint, number, false>
}

/** The open connection. */
export interface LogSocket {
  readonly subscribe: (filter: LogFilter) => Effect.Effect<string, LogSocketError>
  readonly unsubscribe: (subscription: string) => Effect.Effect<void, LogSocketError>
  /** Every subscription's logs; fails when the connection drops. */
  readonly deliveries: Queue.Dequeue<Delivery, LogSocketError>
}

interface RpcAnswer {
  readonly id?: number
  readonly result?: unknown
  readonly error?: { readonly message: string }
  readonly method?: string
  readonly params?: { readonly subscription: string; readonly result: RawLog }
}

interface RawLog {
  readonly address: Hex
  readonly topics: Array<Hex>
  readonly data: Hex
  readonly blockNumber: Hex
  readonly blockHash: Hex
  readonly transactionHash: Hex
  readonly transactionIndex: Hex
  readonly logIndex: Hex
  readonly removed?: boolean
}

const logOf = (raw: RawLog): Log<bigint, number, false> => ({
  address: raw.address,
  topics: raw.topics as [Hex, ...Array<Hex>],
  data: raw.data,
  blockNumber: BigInt(raw.blockNumber),
  blockHash: raw.blockHash,
  transactionHash: raw.transactionHash,
  transactionIndex: Number(raw.transactionIndex),
  logIndex: Number(raw.logIndex),
  removed: raw.removed === true
})

/** Opens a connection to `url`, closed with the scope. */
export const open = (url: string): Effect.Effect<LogSocket, LogSocketError, Scope.Scope> =>
  Effect.gen(function*() {
    const deliveries = yield* Queue.unbounded<Delivery, LogSocketError>()
    const pending = new Map<number, Deferred.Deferred<unknown, LogSocketError>>()
    let nextId = 0

    const drop = (cause: unknown) => {
      const error = new LogSocketError({ operation: "the connection", cause })
      Queue.failCauseUnsafe(deliveries, Cause.fail(error))
      for (const answer of pending.values()) Deferred.doneUnsafe(answer, Effect.fail(error))
      pending.clear()
    }

    const socket = yield* Effect.acquireRelease(
      Effect.callback<WebSocket, LogSocketError>((resume) => {
        const ws = new WebSocket(url)
        ws.onopen = () => resume(Effect.succeed(ws))
        ws.onerror = (event) => resume(Effect.fail(new LogSocketError({ operation: "connecting", cause: event.type })))
      }),
      (ws) => Effect.sync(() => ws.close())
    )

    socket.onerror = (event) => drop(event.type)
    socket.onclose = (event) => drop(`closed (${event.code})`)
    socket.onmessage = (message) => {
      const answer = JSON.parse(String(message.data)) as RpcAnswer
      if (answer.method === "eth_subscription" && answer.params !== undefined) {
        Queue.offerUnsafe(deliveries, { subscription: answer.params.subscription, log: logOf(answer.params.result) })
        return
      }
      const waiting = answer.id === undefined ? undefined : pending.get(answer.id)
      if (waiting === undefined) return
      pending.delete(answer.id!)
      Deferred.doneUnsafe(
        waiting,
        answer.error === undefined
          ? Effect.succeed(answer.result)
          : Effect.fail(new LogSocketError({ operation: "a request", cause: answer.error.message }))
      )
    }

    const request = (method: string, params: ReadonlyArray<unknown>) =>
      Effect.suspend(() => {
        const id = ++nextId
        const answer = Deferred.makeUnsafe<unknown, LogSocketError>()
        pending.set(id, answer)
        socket.send(JSON.stringify({ jsonrpc: "2.0", id, method, params }))
        return Deferred.await(answer).pipe(
          Effect.timeoutOrElse({
            duration: "30 seconds",
            orElse: () => Effect.fail(new LogSocketError({ operation: method, cause: "no answer" }))
          }),
          Effect.mapError((error) => new LogSocketError({ operation: method, cause: error.cause }))
        )
      })

    return {
      subscribe: (filter) => request("eth_subscribe", ["logs", filter]).pipe(Effect.map((id) => String(id))),
      unsubscribe: (subscription) => request("eth_unsubscribe", [subscription]).pipe(Effect.asVoid),
      deliveries
    } satisfies LogSocket
  })
