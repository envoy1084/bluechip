import type { IntentId, RequestId, SigningRequestId } from "@bluechip/domain/Ids"
import * as Effect from "effect/Effect"
import * as Atom from "effect/reactivity/Atom"
import { BluechipApiClient, intentsReactivityKey, liveReactivityKey } from "../../../lib/api/client.ts"
import { signWithPasskey } from "../../../lib/passkey.ts"

const reactivityKeys = [intentsReactivityKey, liveReactivityKey]

// A mutation atom runs one call at a time: a second call interrupts the first, whose caller is then answered with the
// second's result. What cards and rows do side by side gets an atom per intent instead.

/**
 * bluechip's fee on approving an intent now, with the other trades of its plan approving sends: before Face ID,
 * nothing prepared. Read again when intents change.
 */
export const approvalFeeAtom = Atom.family((id: IntentId) =>
  BluechipApiClient.query("intents", "approvalFee", { params: { id }, reactivityKeys })
)

/** The route an intent was sent with, every candidate compared, and the gas it paid. */
export const intentRouteAtom = Atom.family((id: IntentId) =>
  BluechipApiClient.query("intents", "route", { params: { id }, reactivityKeys })
)

/** What an agent's policies would decide for a trade, without trading. */
export const previewIntentAtom = BluechipApiClient.mutation("intents", "preview")

/** Asks an agent to make a trade (decided in the background), or prepares your own for the passkey. */
export const createIntentAtom = BluechipApiClient.mutation("intents", "create")

/** Prepares an agent's trade that needs you for the passkey. */
export const approveIntentAtom = Atom.family((id: IntentId) =>
  BluechipApiClient.runtime.fn(Effect.fnUntraced(function*(requestId: RequestId) {
    const client = yield* BluechipApiClient
    return yield* client.intents.approve({ params: { id }, payload: { requestId } })
  }))
)

/**
 * Says no to agents' trades that wait for you, one after another, each answered on its own so one that fails never
 * stops the rest. One atom per approval, by the trade it leads with.
 */
export const declineIntentsAtom = Atom.family((_lead: IntentId) =>
  BluechipApiClient.runtime.fn(
    Effect.fnUntraced(function*(ids: ReadonlyArray<IntentId>) {
      const client = yield* BluechipApiClient
      return yield* Effect.forEach(ids, (id) => Effect.result(client.intents.decline({ params: { id } })))
    }),
    { reactivityKeys }
  )
)

/** Stops an intent before it's sent. */
export const cancelIntentAtom = Atom.family((id: IntentId) =>
  BluechipApiClient.runtime.fn(
    Effect.fnUntraced(function*() {
      const client = yield* BluechipApiClient
      return yield* client.intents.cancel({ params: { id } })
    }),
    { reactivityKeys }
  )
)

const confirmIntent = Effect.fnUntraced(
  function*(request: { readonly id: SigningRequestId; readonly options: Record<string, unknown> }) {
    const client = yield* BluechipApiClient
    const credential = yield* signWithPasskey(request.options)

    return yield* client.intents.confirm({
      params: { id: request.id },
      payload: { credential }
    })
  }
)

/** Signs a prepared intent with the account's passkey (Face ID) and sends it. */
export const confirmIntentAtom = BluechipApiClient.runtime.fn(confirmIntent)

/** Signs the approval prepared for one intent with the passkey and sends it: one atom per intent. */
export const confirmApprovalAtom = Atom.family((_intent: IntentId) => BluechipApiClient.runtime.fn(confirmIntent))
