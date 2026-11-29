// The work an event or an audit entry belongs to, carried by the fiber: the HTTP request (and its correlation, the
// request itself unless a workflow names its own, as an automation run), the event being handled (its cause), and the
// client that asked. Set by the request middleware and by event consumers; read by `EventLog` and `AuditLog`.
import type { EventId } from "@bluechip/domain/Ids"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Option from "effect/Option"

/** What a write belongs to. */
export interface Work {
  readonly requestId: string | null
  readonly correlationId: string | null
  readonly causationId: EventId | null
  /** The caller's address and user agent, as they arrived: `AuditLog` keeps a salted hash and a family, never these. */
  readonly client: { readonly address: string; readonly userAgent: string } | null
}

/** The current work: none outside a request or a consumer. */
export const EventContext = Context.Reference<Work>("@bluechip/server/EventContext", {
  defaultValue: () => ({ requestId: null, correlationId: null, causationId: null, client: null })
})

/** The current trace's id, when there is one. */
export const currentTraceId = Effect.map(
  Effect.option(Effect.currentSpan),
  Option.match({
    onNone: () => null,
    onSome: (span) => span.traceId
  })
)

/** Runs `effect` as part of the work `correlationId` names (an automation run, a conversation). */
export const withCorrelation = (correlationId: string) => <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.gen(function*() {
    const work = yield* EventContext
    return yield* Effect.provideService(effect, EventContext, { ...work, correlationId })
  })
