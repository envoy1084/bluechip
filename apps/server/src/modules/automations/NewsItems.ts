import { NewsItem } from "@bluechip/domain/automations/Run"
import type { NewsItemId } from "@bluechip/domain/Ids"
import { and, asc, desc, eq, gte, inArray, isNull } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { typeid } from "typeid-js"
import { Database } from "../../platform/db/Database.ts"
import { newsItems } from "./tables.ts"

/** A story as a source reports it, before it is stored. */
export interface Story {
  readonly source: string
  readonly sourceId: string
  readonly symbols: ReadonlyArray<string>
  readonly headline: string
  readonly summary: string
  readonly url: string | null
  readonly publishedAt: DateTime.Utc
}

const toNewsItem = (row: typeof newsItems.$inferSelect): NewsItem =>
  new NewsItem({
    id: row.id as NewsItemId,
    source: row.source,
    symbols: row.symbols,
    headline: row.headline,
    summary: row.summary,
    url: row.url,
    publishedAt: row.publishedAt
  })

// How far back a story stored but never handled is looked for again.
const UNHANDLED_WITHIN = { days: 1 }

/**
 * The news stories bluechip read: each stored once per source and id, handled once its fires started, and read back
 * for judgments.
 */
export class NewsItems extends Context.Service<NewsItems, {
  /** Stores the stories not seen before and returns those and the ones stored but not handled yet, in the order given. */
  readonly ingest: (stories: ReadonlyArray<Story>) => Effect.Effect<ReadonlyArray<NewsItem>>
  /** Marks stories handled: the fires they start have started. */
  readonly handled: (ids: ReadonlyArray<string>) => Effect.Effect<void>
  readonly get: (id: string) => Effect.Effect<NewsItem | undefined>
  /**
   * Where to read the news on from: when the oldest story of the last day not handled yet was published, else the
   * newest story stored.
   */
  readonly latest: Effect.Effect<DateTime.Utc | undefined>
}>()("@bluechip/server/NewsItems") {
  static readonly layer = Layer.effect(
    NewsItems,
    Effect.gen(function*() {
      const db = yield* Database

      const ingest = Effect.fn("NewsItems.ingest")(function*(stories: ReadonlyArray<Story>) {
        const now = yield* DateTime.now
        const unhandled: Array<NewsItem> = []
        for (const story of stories) {
          const [added] = yield* db.insert(newsItems).values({
            id: typeid("news").toString() as `news_${string}`,
            source: story.source,
            sourceId: story.sourceId,
            symbols: [...story.symbols],
            headline: story.headline,
            summary: story.summary,
            url: story.url,
            publishedAt: story.publishedAt,
            receivedAt: now
          }).onConflictDoNothing().returning().pipe(Effect.orDie)
          const [row] = added !== undefined ? [added] : yield* db.select().from(newsItems).where(and(
            eq(newsItems.source, story.source),
            eq(newsItems.sourceId, story.sourceId),
            isNull(newsItems.handledAt)
          )).pipe(Effect.orDie)
          if (row !== undefined) unhandled.push(toNewsItem(row))
        }
        return unhandled
      })

      const handled = Effect.fn("NewsItems.handled")(function*(ids: ReadonlyArray<string>) {
        if (ids.length === 0) return
        yield* db.update(newsItems).set({ handledAt: yield* DateTime.now })
          .where(inArray(newsItems.id, ids as Array<`news_${string}`>)).pipe(Effect.orDie)
      })

      const get = Effect.fn("NewsItems.get")(function*(id: string) {
        const [row] = yield* db.select().from(newsItems).where(eq(newsItems.id, id as `news_${string}`))
          .pipe(Effect.orDie)
        return row === undefined ? undefined : toNewsItem(row)
      })

      const latest = Effect.gen(function*() {
        const since = DateTime.subtract(yield* DateTime.now, UNHANDLED_WITHIN)
        const [unhandled] = yield* db.select({ at: newsItems.publishedAt }).from(newsItems)
          .where(and(isNull(newsItems.handledAt), gte(newsItems.receivedAt, since)))
          .orderBy(asc(newsItems.publishedAt)).limit(1).pipe(Effect.orDie)
        if (unhandled !== undefined) return unhandled.at
        const [newest] = yield* db.select({ at: newsItems.publishedAt }).from(newsItems)
          .orderBy(desc(newsItems.publishedAt)).limit(1).pipe(Effect.orDie)
        return newest?.at
      })

      return NewsItems.of({ ingest, handled, get, latest })
    })
  )
}
