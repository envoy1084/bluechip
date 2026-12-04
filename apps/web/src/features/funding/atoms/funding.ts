import type { SigningRequestId } from "@bluechip/domain/Ids"
import * as Effect from "effect/Effect"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import { BluechipApiClient, liveReactivityKey, portfolioReactivityKey } from "../../../lib/api/client.ts"
import { signWithPasskey } from "../../../lib/passkey.ts"

/** Prepares a withdrawal: the server builds it and returns what the passkey signs. */
export const prepareWithdrawalAtom = BluechipApiClient.mutation("transfers", "prepareWithdrawal")

/** Signs a prepared withdrawal with the account's passkey (Face ID) and sends it. */
export const confirmWithdrawalAtom = BluechipApiClient.runtime.fn(
  Effect.fnUntraced(function*(request: { readonly id: SigningRequestId; readonly options: Record<string, unknown> }) {
    const client = yield* BluechipApiClient
    const credential = yield* signWithPasskey(request.options)

    return yield* client.transfers.confirmWithdrawal({
      params: { id: request.id },
      payload: { credential }
    })
  }),
  { reactivityKeys: [portfolioReactivityKey, liveReactivityKey] }
)

const resolutions = Atom.family((name: string) =>
  BluechipApiClient.query("names", "resolve", { query: { name }, timeToLive: "1 minute" })
)

const nothingToResolve = Atom.make(AsyncResult.initial())

/** Where sending to a name goes on Base; nothing is asked for `""`. */
export const resolveNameAtom = (name: string) => name === "" ? nothingToResolve : resolutions(name)
