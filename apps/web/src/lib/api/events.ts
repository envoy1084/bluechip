import { ClientOutdated, Unauthenticated } from "@bluechip/domain/Errors"
import { heartbeatInterval, type LiveEvent } from "@bluechip/domain/Events"
import type { Area } from "@bluechip/domain/events/Areas"
import type { EventId } from "@bluechip/domain/Ids"
import type { Intent } from "@bluechip/domain/intents/Intent"
import type { MarketPrice, StockSymbol } from "@bluechip/domain/market/Market"
import type { Trade } from "@bluechip/domain/trading/Trade"
import * as Data from "effect/Data"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Option from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import * as Reactivity from "effect/reactivity/Reactivity"
import * as Schedule from "effect/Schedule"
import * as Stream from "effect/Stream"
import {
  agentsReactivityKey,
  automationsReactivityKey,
  BluechipApiClient,
  channelsReactivityKey,
  intentsReactivityKey,
  liveReactivityKey,
  notificationsReactivityKey,
  planReactivityKey,
  portfolioReactivityKey,
  securityReactivityKey,
  usageReactivityKey
} from "./client.ts"

/**
 * The state of the live stream, for the connection banner. `outdated` means this build must reload; `signedOut` means
 * the session ended (the stream needs one).
 */
export type Connection = "connecting" | "live" | "reconnecting" | "outdated" | "signedOut"

export const connectionAtom = Atom.make<Connection>("connecting")

/** Market prices from `PriceTick` events, by stock: newer than any fetched list while the stream is live. */
export const livePricesAtom = Atom.make<ReadonlyMap<StockSymbol, MarketPrice>>(new Map())

/** Trades as `TradeUpdated` events report them, by id: newer than anything fetched while the stream is live. */
export const liveTradesAtom = Atom.make<ReadonlyMap<string, Trade>>(new Map())

/** Intents as `IntentChanged` events report them, by id: newer than anything fetched while the stream is live. */
export const liveIntentsAtom = Atom.make<ReadonlyMap<string, Intent>>(new Map())

/** The stream ended or went silent (a deploy, a restart, a dead proxy); treated like a dropped connection. */
class StreamClosed extends Data.TaggedError("StreamClosed") {}

// What each area of the event log's `Changed` and `Resync` reads again.
const AREA_KEYS: Readonly<Record<Area, ReadonlyArray<string>>> = {
  portfolio: [portfolioReactivityKey],
  intents: [intentsReactivityKey, usageReactivityKey],
  agents: [agentsReactivityKey, automationsReactivityKey],
  automations: [automationsReactivityKey],
  account: [securityReactivityKey, channelsReactivityKey],
  plan: [planReactivityKey]
}

const keysOf = (areas: ReadonlyArray<Area>) => [...new Set(areas.flatMap((area) => AREA_KEYS[area]))]

const reconnectSchedule = Schedule.min([Schedule.exponential("1 second"), Schedule.spaced("30 seconds")])

/**
 * The latest live event. Mounted while a component reads it; reconnects with backoff, after the last `Changed` it saw
 * (the server starts with a `Resync` of what was missed), and after a reconnect refetches every query tagged with
 * {@link liveReactivityKey}.
 */
export const liveEventAtom = BluechipApiClient.runtime.atom((get) => {
  let reconnecting = false
  let after: EventId | undefined
  const setConnection = (connection: Connection) =>
    Effect.sync(() => {
      reconnecting = connection === "reconnecting"
      get.set(connectionAtom, connection)
    })
  const watch = Effect.suspend(() =>
    BluechipApiClient.use((client) => client.events.watch({ query: after === undefined ? {} : { after } }))
  )
  return Stream.unwrap(watch).pipe(
    Stream.tap((event) =>
      Effect.andThen(
        reconnecting
          ? Effect.andThen(setConnection("live"), Reactivity.invalidate([liveReactivityKey]))
          : setConnection("live"),
        Effect.suspend(() => {
          // `get.once` reads without depending: a dependency would rebuild this atom (and reconnect the stream) on
          // every write below, dropping the events that follow.
          if (event._tag === "Changed") {
            after = event.eventId
            return Reactivity.invalidate(keysOf(event.areas))
          }
          if (event._tag === "Resync") return Reactivity.invalidate(keysOf(event.areas))
          if (event._tag === "TradeUpdated") {
            get.set(liveTradesAtom, new Map(get.once(liveTradesAtom)).set(event.trade.id, event.trade))
            return Reactivity.invalidate([portfolioReactivityKey])
          }
          // An agent removed or ended takes its automations with it (deleted, or paused).
          if (event._tag === "AgentChanged") {
            return Reactivity.invalidate([agentsReactivityKey, automationsReactivityKey])
          }
          if (event._tag === "IntentChanged") {
            const { intent } = event
            get.set(liveIntentsAtom, new Map(get.once(liveIntentsAtom)).set(intent.id, intent))
            // A fill through an agent moves what its session has used.
            return Reactivity.invalidate(
              intent.status === "filled" && intent.agentId !== null ?
                [intentsReactivityKey, usageReactivityKey] :
                [intentsReactivityKey]
            )
          }
          if (event._tag === "NotificationAdded") {
            const { kind } = event.notification
            // A chat linked or unlinked from Telegram changes the settings page's list too.
            return Reactivity.invalidate(
              kind === "chatLinked" || kind === "chatUnlinked" ?
                [notificationsReactivityKey, channelsReactivityKey] :
                [notificationsReactivityKey]
            )
          }
          if (event._tag === "AutomationRan") return Reactivity.invalidate([automationsReactivityKey])
          if (event._tag === "AccountChanged") return Reactivity.invalidate([securityReactivityKey])
          if (event._tag === "PortfolioChanged" || event._tag === "TransferUpdated") {
            return Reactivity.invalidate([portfolioReactivityKey])
          }
          if (event._tag !== "PriceTick") return Effect.void

          const prices = new Map(get.once(livePricesAtom))
          for (const price of event.prices) prices.set(price.symbol, price)
          get.set(livePricesAtom, prices)
          return Effect.void
        })
      )
    ),
    Stream.timeoutOrElse({
      duration: Duration.times(heartbeatInterval, 3),
      orElse: () => Stream.fail(new StreamClosed())
    }),
    Stream.concat(Stream.fail(new StreamClosed())),
    Stream.catch((error) =>
      error instanceof ClientOutdated || error instanceof Unauthenticated
        ? Stream.drain(Stream.fromEffect(setConnection(error instanceof ClientOutdated ? "outdated" : "signedOut")))
          .pipe(Stream.concat(Stream.never))
        : Stream.fromEffect(setConnection("reconnecting")).pipe(Stream.drain, Stream.concat(Stream.fail(error)))
    ),
    Stream.retry(reconnectSchedule)
  )
})

/** The latest heartbeat, kept while other events arrive. */
export const heartbeatAtom = Atom.make((get): Extract<LiveEvent, { _tag: "Heartbeat" }> | undefined => {
  const result = get(liveEventAtom)
  if (AsyncResult.isSuccess(result) && result.value._tag === "Heartbeat") return result.value
  return Option.getOrUndefined(get.self<Extract<LiveEvent, { _tag: "Heartbeat" }> | undefined>())
})
