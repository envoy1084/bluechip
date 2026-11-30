import { assert, describe, it } from "@effect/vitest"
import * as ClusterSchema from "effect/cluster/ClusterSchema"
import * as Entity from "effect/cluster/Entity"
import * as Singleton from "effect/cluster/Singleton"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as Queue from "effect/Queue"
import * as Rpc from "effect/rpc/Rpc"
import * as Schema from "effect/Schema"
import * as Scope from "effect/Scope"
import { EngineMessages } from "../../../../src/platform/engine/Engine.ts"
import { SHARDS_PER_GROUP } from "../../../../src/platform/engine/ShardGroups.ts"
import { dropEngineTables, testRunner } from "../../../utils/TestEngine.ts"

// An entity in the `trading` group that answers with the runner holding it.
const Where = Entity.make("Where", [Rpc.make("Ask", { success: Schema.String })])
  .annotate(ClusterSchema.ShardGroup, () => "trading")

// A persisted entity in the `trading` group, whose runs never finish: what's sent to it stays unprocessed.
const Queued = Entity.make("Queued", [Rpc.make("Run").annotate(ClusterSchema.Persisted, true)])
  .annotate(ClusterSchema.ShardGroup, () => "trading")

const hosting = (runner: string) => Where.toLayer(Effect.succeed({ Ask: () => Effect.succeed(runner) }))

const ids = Array.from({ length: 32 }, (_, index) => `account-${index}`)

// A runner of its own, closed by closing its scope (as a process stopping gracefully).
const start = Effect.fnUntraced(function*<A, E>(layer: Layer.Layer<A, E>) {
  const scope = yield* Scope.make()
  yield* Layer.buildWithScope(layer, scope)
  return scope
})

describe("engineLayer", () => {
  it.live("a runner takes a whole group of the deployment's 2,048 shards", () =>
    Effect.gen(function*() {
      const prefix = `cluster_t${crypto.randomUUID().slice(0, 8)}`
      yield* Layer.build(dropEngineTables(prefix))
      yield* start(hosting("only").pipe(Layer.provideMerge(testRunner("trading", prefix, SHARDS_PER_GROUP))))
      const client = yield* Layer.build(testRunner("api", prefix, SHARDS_PER_GROUP))
      const make = yield* Where.client.pipe(Effect.provide(client))

      const answers = yield* Effect.forEach(ids, (id) => make(id).Ask(), { concurrency: "unbounded" })

      assert.deepStrictEqual(new Set(answers), new Set(["only"]))
    }).pipe(Effect.scoped))

  it.live(
    "two runners share a group's shards, and one stopping hands its entities to the other",
    () =>
      Effect.gen(function*() {
        const prefix = `cluster_t${crypto.randomUUID().slice(0, 8)}`
        yield* Layer.build(dropEngineTables(prefix))
        const first = yield* start(hosting("first").pipe(Layer.provideMerge(testRunner("trading", prefix))))
        yield* start(hosting("second").pipe(Layer.provideMerge(testRunner("trading", prefix))))
        const client = yield* Layer.build(testRunner("api", prefix))
        const make = yield* Where.client.pipe(Effect.provide(client))
        const ask = Effect.forEach(ids, (id) => make(id).Ask(), { concurrency: "unbounded" })

        // Until both have joined, the first holds every shard.
        yield* ask.pipe(Effect.repeat({ until: (answers) => new Set(answers).size === 2 }))
        yield* Scope.close(first, Exit.void)
        const after = yield* ask.pipe(
          Effect.repeat({ until: (answers) => answers.every((runner) => runner === "second") })
        )

        assert.deepStrictEqual(new Set(after), new Set(["second"]))
      }).pipe(Effect.scoped)
  )

  it.live("a singleton runs on one runner, and on the other once that one stops", () =>
    Effect.gen(function*() {
      const prefix = `cluster_t${crypto.randomUUID().slice(0, 8)}`
      yield* Layer.build(dropEngineTables(prefix))
      const started = yield* Queue.unbounded<string>()
      const singleton = (runner: string) =>
        Singleton.make(`${prefix}/feed`, Effect.andThen(Queue.offer(started, runner), Effect.never), {
          shardGroup: "singletons"
        })
      const runners = {
        first: yield* start(singleton("first").pipe(Layer.provide(testRunner("control", prefix)))),
        second: yield* start(singleton("second").pipe(Layer.provide(testRunner("control", prefix))))
      }

      const holder = yield* Queue.take(started)
      yield* Scope.close(runners[holder as keyof typeof runners], Exit.void)
      const next = yield* Queue.take(started)

      assert.deepStrictEqual(new Set([holder, next]), new Set(["first", "second"]))
    }).pipe(Effect.scoped))
})

describe("EngineMessages", () => {
  it.live("unprocessed: the messages no runner has processed yet, by entity type", () =>
    Effect.gen(function*() {
      const prefix = `cluster_t${crypto.randomUUID().slice(0, 8)}`
      yield* Layer.build(dropEngineTables(prefix))
      yield* Layer.build(
        Queued.toLayer(Effect.succeed({ Run: () => Effect.never })).pipe(
          Layer.provideMerge(testRunner("trading", prefix))
        )
      )
      const client = yield* Layer.build(testRunner("api", prefix))
      const make = yield* Queued.client.pipe(Effect.provide(client))
      yield* Effect.forEach(["account-1", "account-2"], (id) => make(id).Run(undefined, { discard: true }), {
        discard: true
      })

      const unprocessed = yield* EngineMessages.use((messages) => messages.unprocessed).pipe(
        Effect.provide(client)
      )

      assert.deepStrictEqual(unprocessed, new Map([["Queued", 2]]))
    }).pipe(Effect.scoped))
})
