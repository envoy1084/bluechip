import {
  ChannelLink,
  LINK_CODE_ALPHABET,
  LINK_CODE_MINUTES,
  LinkCode,
  type Platform
} from "@bluechip/domain/channels/Channel"
import { type LimitReached, NotFound, type Paused } from "@bluechip/domain/Errors"
import { LiveEvent } from "@bluechip/domain/Events"
import type { ChannelLinkId, ConversationId, UserId } from "@bluechip/domain/Ids"
import { and, asc, eq, gt, isNull } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { createHash, randomInt } from "node:crypto"
import { typeid } from "typeid-js"
import { Database, type Transaction } from "../../platform/db/Database.ts"
import { EventLog } from "../../platform/eventlog/EventLog.ts"
import { LiveEvents } from "../../platform/live/LiveEvents.ts"
import { Switches } from "../../platform/switches/Switches.ts"
import { ChannelsLinks as ChannelsLinksMetric, count } from "../../platform/telemetry/Metrics.ts"
import { Analytics } from "../analytics/Analytics.ts"
import { AuditLog } from "../audit/AuditLog.ts"
import { Entitlements } from "../plans/Entitlements.ts"
import { channelLinkCodes, channelLinks } from "./tables.ts"
import { TelegramConfig } from "./telegram/TelegramConfig.ts"

export type ChannelLinkRow = typeof channelLinks.$inferSelect

const hashOf = (code: string) => createHash("sha256").update(code).digest("hex")

const toLink = (row: ChannelLinkRow) =>
  new ChannelLink({ id: row.id as ChannelLinkId, platform: row.platform, name: row.name, linkedAt: row.linkedAt })

/** Who sent a code, and from which chat: the platform's ids, and the name it gives them. */
interface ChatOrigin {
  readonly platform: Platform
  readonly chatId: string
  readonly externalUserId: string
  readonly name: string | null
}

/**
 * Chats linked to accounts. The app makes a one-time code (10 minutes, one at a time per platform, stored hashed);
 * sending it to the bot from a private chat links that chat, unless it is linked already (it never moves to another
 * account until it is unlinked). Either side unlinks it. Every link and unlink is a
 * security notification on every channel, and goes into the audit trail.
 */
export class ChannelLinks extends Context.Service<ChannelLinks, {
  readonly createCode: (userId: UserId, platform: Platform) => Effect.Effect<LinkCode, LimitReached | Paused>
  /**
   * Links the chat with the user whose code this is; `undefined` for a code that's wrong, used or expired, and
   * `alreadyLinked` for a chat linked now (to that account or another), until it is unlinked.
   */
  readonly redeem: (code: string, origin: ChatOrigin) => Effect.Effect<ChannelLinkRow | "alreadyLinked" | undefined>
  /** The link of a chat, while it is linked. */
  readonly ofChat: (platform: Platform, chatId: string) => Effect.Effect<ChannelLinkRow | undefined>
  /** The link with this id, linked or not. */
  readonly get: (id: string) => Effect.Effect<ChannelLinkRow | undefined>
  /** The user's linked chats, on one platform or all. */
  readonly ofUser: (userId: UserId, platform?: Platform | undefined) => Effect.Effect<ReadonlyArray<ChannelLinkRow>>
  readonly list: (userId: UserId) => Effect.Effect<ReadonlyArray<ChannelLink>>
  /** Unlinks one of the user's chats, from the app. */
  readonly unlink: (userId: UserId, id: string) => Effect.Effect<void, NotFound>
  /** Unlinks a chat from the chat itself; `undefined` when it wasn't linked. */
  readonly unlinkChat: (platform: Platform, chatId: string) => Effect.Effect<ChannelLinkRow | undefined>
  /** Unlinks a chat whose person blocked the bot: the platform refuses every message to it. */
  readonly blocked: (platform: Platform, chatId: string) => Effect.Effect<void>
  /** Remembers the conversation a chat continues. */
  readonly setConversation: (id: ChannelLinkRow["id"], conversationId: ConversationId) => Effect.Effect<void>
}>()("@bluechip/server/ChannelLinks") {
  static readonly layer = Layer.effect(
    ChannelLinks,
    Effect.gen(function*() {
      const db = yield* Database
      const events = yield* EventLog
      const live = yield* LiveEvents
      const audit = yield* AuditLog
      const analytics = yield* Analytics
      const telegram = yield* TelegramConfig
      const switches = yield* Switches
      const entitlements = yield* Entitlements

      const createCode = Effect.fn("ChannelLinks.createCode")(function*(userId: UserId, platform: Platform) {
        // Refused while bluechip has Telegram switched off, or the user's plan doesn't include it.
        yield* switches.require("telegram")
        yield* entitlements.requireFlag(userId, "channels.telegram")

        const code = Array.from({ length: 8 }, () => LINK_CODE_ALPHABET[randomInt(LINK_CODE_ALPHABET.length)]).join("")
        const expiresAt = DateTime.add(yield* DateTime.now, { minutes: LINK_CODE_MINUTES })

        yield* db.transaction((tx) =>
          Effect.gen(function*() {
            yield* tx.delete(channelLinkCodes).where(and(
              eq(channelLinkCodes.userId, userId as `user_${string}`),
              eq(channelLinkCodes.platform, platform)
            ))
            yield* tx.insert(channelLinkCodes).values({
              codeHash: hashOf(code),
              userId: userId as `user_${string}`,
              platform,
              expiresAt,
              usedAt: null
            })
          })
        ).pipe(Effect.orDie)

        const bot = telegram.username
        return new LinkCode({
          platform,
          code,
          bot: bot === undefined ? null : `@${bot}`,
          deepLink: bot === undefined ? null : `https://t.me/${bot}?start=${code}`,
          expiresAt
        })
      })

      // The change's audit entry and event (its notification is made from it), in the change's transaction; the rest
      // is told once it's committed.
      const recorded = Effect.fnUntraced(function*(
        tx: Transaction,
        row: ChannelLinkRow,
        change: "linked" | "unlinked" | "blocked"
      ) {
        const userId = row.userId as UserId
        yield* audit.record(tx, {
          userId,
          actor: change === "blocked" ? "system" : "user",
          via: change === "blocked" ? "telegram" : row.platform,
          action: change === "linked" ? "channel.link" : "channel.unlink",
          target: { type: "channelLink", id: row.id },
          outcome: "allowed",
          reason: change === "blocked" ? "blocked" : null,
          summary: change === "linked" ?
            "Telegram linked" :
            change === "blocked" ?
            "Telegram unlinked: the bot was blocked" :
            "Telegram unlinked"
        })
        yield* events.append(
          tx,
          change === "linked" ?
            { _tag: "ChannelLinked", linkId: row.id as ChannelLinkId, platform: row.platform } :
            {
              _tag: "ChannelUnlinked",
              linkId: row.id as ChannelLinkId,
              platform: row.platform,
              blocked: change === "blocked"
            },
          { userId, account: null }
        )
      })

      const told = (row: ChannelLinkRow, change: "linked" | "unlinked" | "blocked") =>
        Effect.andThen(
          Effect.andThen(events.wake, live.publish(LiveEvent.cases.AccountChanged.make({}), row.userId as UserId)),
          count(ChannelsLinksMetric, { platform: row.platform, change }).pipe(
            Effect.andThen(
              row.platform !== "telegram" ? Effect.void : analytics.capture(row.userId as UserId, {
                _tag: change === "linked" ? "telegram_linked" : "telegram_unlinked"
              }, {
                id: `${row.id}:${change === "linked" ? "linked" : "unlinked"}`,
                set: { telegram_linked: change === "linked" }
              })
            )
          )
        )

      const get = Effect.fn("ChannelLinks.get")(function*(id: string) {
        const [row] = yield* db.select().from(channelLinks).where(eq(channelLinks.id, id as `channellink_${string}`))
          .pipe(Effect.orDie)
        return row
      })

      const ofChat = Effect.fn("ChannelLinks.ofChat")(function*(platform: Platform, chatId: string) {
        const [row] = yield* db.select().from(channelLinks).where(and(
          eq(channelLinks.platform, platform),
          eq(channelLinks.chatId, chatId),
          isNull(channelLinks.unlinkedAt)
        )).pipe(Effect.orDie)
        return row
      })

      const redeem = Effect.fn("ChannelLinks.redeem")(function*(code: string, origin: ChatOrigin) {
        // A chat is linked to one account at a time, and a code never moves it: whoever sent the code may not be the
        // account's owner. It is refused until the chat is unlinked, and the code stays unused for then.
        const linkedNow = yield* ofChat(origin.platform, origin.chatId)
        if (linkedNow !== undefined) {
          yield* count(ChannelsLinksMetric, { platform: origin.platform, change: "refused" })
          if (origin.platform === "telegram") {
            yield* analytics.capture(linkedNow.userId as UserId, { _tag: "telegram_link_refused" }, {
              id: `${linkedNow.id}:refused:${hashOf(code)}`
            })
          }
          return "alreadyLinked" as const
        }

        const now = yield* DateTime.now
        const linked = yield* db.transaction((tx) =>
          Effect.gen(function*() {
            const [used] = yield* db.update(channelLinkCodes).set({ usedAt: now }).where(and(
              eq(channelLinkCodes.codeHash, hashOf(code)),
              eq(channelLinkCodes.platform, origin.platform),
              isNull(channelLinkCodes.usedAt),
              gt(channelLinkCodes.expiresAt, now)
            )).returning()
            if (used === undefined) return undefined

            const [row] = yield* db.insert(channelLinks).values({
              id: typeid("channellink").toString() as `channellink_${string}`,
              userId: used.userId,
              platform: origin.platform,
              externalUserId: origin.externalUserId,
              chatId: origin.chatId,
              name: origin.name,
              conversationId: null,
              linkedAt: now,
              unlinkedAt: null
            }).returning()
            yield* recorded(tx, row!, "linked")
            return row!
          })
        ).pipe(Effect.orDie)
        if (linked === undefined) return undefined

        yield* told(linked, "linked")
        return linked
      })

      const ofUser = Effect.fn("ChannelLinks.ofUser")(function*(userId: UserId, platform?: Platform | undefined) {
        return yield* db.select().from(channelLinks).where(and(
          eq(channelLinks.userId, userId as `user_${string}`),
          platform === undefined ? undefined : eq(channelLinks.platform, platform),
          isNull(channelLinks.unlinkedAt)
        )).orderBy(asc(channelLinks.linkedAt)).pipe(Effect.orDie)
      })

      const close = Effect.fnUntraced(function*(row: ChannelLinkRow, change: "unlinked" | "blocked" = "unlinked") {
        const now = yield* DateTime.now
        const closed = yield* db.transaction((tx) =>
          Effect.gen(function*() {
            const [closed] = yield* db.update(channelLinks).set({ unlinkedAt: now })
              .where(and(eq(channelLinks.id, row.id), isNull(channelLinks.unlinkedAt))).returning()
            if (closed !== undefined) yield* recorded(tx, closed, change)
            return closed
          })
        ).pipe(Effect.orDie)
        if (closed !== undefined) yield* told(closed, change)
        return closed
      })

      const unlink = Effect.fn("ChannelLinks.unlink")(function*(userId: UserId, id: string) {
        const [row] = yield* db.select().from(channelLinks).where(and(
          eq(channelLinks.id, id as `channellink_${string}`),
          eq(channelLinks.userId, userId as `user_${string}`),
          isNull(channelLinks.unlinkedAt)
        )).pipe(Effect.orDie)
        if (row === undefined) return yield* new NotFound({ resource: "channelLink", id })
        yield* close(row)
      })

      const unlinkChat = Effect.fn("ChannelLinks.unlinkChat")(function*(platform: Platform, chatId: string) {
        const row = yield* ofChat(platform, chatId)
        return row === undefined ? undefined : yield* close(row)
      })

      const blocked = Effect.fn("ChannelLinks.blocked")(function*(platform: Platform, chatId: string) {
        const row = yield* ofChat(platform, chatId)
        if (row !== undefined) yield* close(row, "blocked")
      })

      const setConversation = (id: ChannelLinkRow["id"], conversationId: ConversationId) =>
        db.update(channelLinks).set({ conversationId: conversationId as `conversation_${string}` })
          .where(eq(channelLinks.id, id)).pipe(Effect.orDie, Effect.asVoid)

      return ChannelLinks.of({
        get,
        createCode,
        redeem,
        ofChat,
        ofUser,
        list: (userId) => Effect.map(ofUser(userId), (rows) => rows.map(toLink)),
        unlink,
        unlinkChat,
        blocked,
        setConversation
      })
    })
  )
}
