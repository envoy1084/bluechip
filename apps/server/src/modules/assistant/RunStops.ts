// Stopping the assistant's runs from any runner: a run is held in the memory of the process running it, so Stop and
// deleting a conversation reach it through Valkey. Each run is registered under its id (whose it is, and its
// conversation's) while it goes; a stop is published on one channel every process listens on, and the process running
// the run stops it. With Valkey down, a stop reaches only this process's runs.
import type { ConversationId, UserId } from "@bluechip/domain/Ids"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Redis from "effect/persistence/Redis"
import * as Queue from "effect/Queue"
import * as Schedule from "effect/Schedule"
import { VALKEY_PREFIX } from "../../platform/valkey/Valkey.ts"

/** The channel stops go out on: `run:<id>` or `conversation:<id>`. */
const STOPS = `${VALKEY_PREFIX}assistant:stops`

const runKey = (runId: string) => `${VALKEY_PREFIX}assistant:run:${runId}`
const busyKey = (conversationId: string) => `${VALKEY_PREFIX}assistant:busy:${conversationId}`
const closingKey = (conversationId: string) => `${VALKEY_PREFIX}assistant:closing:${conversationId}`

/** Longer than a turn ever takes (a user's turn slot lasts 10 minutes), so a runner that dies leaves nothing behind. */
const RUN_SECONDS = "900"

/** How long a conversation being deleted refuses new runs, at most. */
const CLOSING_SECONDS = "60"

/** How long deleting a conversation waits for its runs on other runners to store what they got to. */
const STOPPING_WAIT = "30 seconds"

interface LocalRun {
  readonly userId: UserId
  readonly conversationId: ConversationId
  readonly stop: Effect.Effect<void>
}

/** Stops the assistant's runs wherever they run. */
export class RunStops extends Context.Service<RunStops, {
  /** A run started in this process: `stop` stops it, from any runner, until it `ended`. */
  readonly started: (run: {
    readonly runId: string
    readonly userId: UserId
    readonly conversationId: ConversationId
    readonly stop: Effect.Effect<void>
  }) => Effect.Effect<void>
  /** The run has stored everything it got to. */
  readonly ended: (runId: string) => Effect.Effect<void>
  /** Stops one of the user's runs, wherever it runs; `false` when the user has no run going by that id. */
  readonly stop: (userId: UserId, runId: string) => Effect.Effect<boolean>
  /**
   * Runs `remove` once the conversation's runs, wherever they run, are stopped and have stored what they got to (or
   * after 30 seconds); no new run starts in it meanwhile.
   */
  readonly closing: <A, E, R>(
    conversationId: ConversationId,
    remove: Effect.Effect<A, E, R>
  ) => Effect.Effect<A, E, R>
  /** Whether the conversation is being deleted. */
  readonly isClosing: (conversationId: ConversationId) => Effect.Effect<boolean>
}>()("@bluechip/server/RunStops") {
  static readonly layer = Layer.effect(
    RunStops,
    Effect.gen(function*() {
      const redis = yield* Redis.Redis
      const local = new Map<string, LocalRun>()

      const send = <A>(command: string, ...args: ReadonlyArray<string>) =>
        redis.send<A>(command, ...args).pipe(
          Effect.tapError((error) => Effect.logWarning("Valkey didn't answer for the assistant's runs", error)),
          Effect.option
        )

      const stopLocal = (message: string) =>
        Effect.forEach(
          [...local].filter(([runId, run]) =>
            message === `run:${runId}` || message === `conversation:${run.conversationId}`
          ),
          ([, run]) => run.stop,
          { discard: true }
        )

      // One subscription per process, made before the layer is built; one that fails is made again.
      const listen = (messages: Queue.Dequeue<Redis.RedisMessage, Redis.RedisError>) =>
        Queue.take(messages).pipe(Effect.flatMap((message) => stopLocal(message.message)), Effect.forever)
      const resubscribe = Effect.scoped(Effect.flatMap(redis.subscribe(STOPS), listen)).pipe(
        Effect.tapError((error) => Effect.logWarning("The assistant's stops subscription dropped", error)),
        Effect.retry(Schedule.spaced("1 second"))
      )
      yield* listen(yield* redis.subscribe(STOPS)).pipe(Effect.catch(() => resubscribe), Effect.forkScoped)

      const publish = (message: string) => Effect.andThen(stopLocal(message), send("PUBLISH", STOPS, message))

      return RunStops.of({
        started: Effect.fnUntraced(function*(run) {
          local.set(run.runId, { userId: run.userId, conversationId: run.conversationId, stop: run.stop })
          yield* send("SET", runKey(run.runId), run.userId, "EX", RUN_SECONDS)
          yield* send("SET", busyKey(run.conversationId), run.runId, "EX", RUN_SECONDS)
        }),
        ended: Effect.fnUntraced(function*(runId) {
          const run = local.get(runId)
          local.delete(runId)
          yield* send("DEL", runKey(runId))
          if (run !== undefined) yield* send("DEL", busyKey(run.conversationId))
        }),
        stop: Effect.fnUntraced(function*(userId, runId) {
          const owner = yield* send<string | null>("GET", runKey(runId))
          const known = owner._tag === "Some" ? owner.value === userId : local.get(runId)?.userId === userId
          if (!known) return false
          yield* publish(`run:${runId}`)
          return true
        }),
        closing: (conversationId, remove) =>
          Effect.gen(function*() {
            yield* send("SET", closingKey(conversationId), "1", "EX", CLOSING_SECONDS)
            yield* publish(`conversation:${conversationId}`)
            yield* send<string | null>("GET", busyKey(conversationId)).pipe(
              Effect.repeat({
                until: (busy) => busy._tag === "None" || busy.value === null,
                schedule: Schedule.spaced("200 millis")
              }),
              Effect.timeoutOption(STOPPING_WAIT)
            )
            return yield* remove
          }).pipe(Effect.ensuring(send("DEL", closingKey(conversationId)))),
        isClosing: (conversationId) =>
          Effect.map(
            send<number>("EXISTS", closingKey(conversationId)),
            (exists) => exists._tag === "Some" && Number(exists.value) === 1
          )
      })
    })
  )
}
