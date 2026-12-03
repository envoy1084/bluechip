import type { Checkout } from "@bluechip/domain/billing/Billing"
import * as Effect from "effect/Effect"
import {
  BluechipApiClient,
  liveReactivityKey,
  planReactivityKey,
  portfolioReactivityKey
} from "../../../lib/api/client.ts"
import { signWithPasskey } from "../../../lib/passkey.ts"

/**
 * Your plan in force and until when, a smaller plan paid to start after it, every payment, newest first, and what you
 * traded in the last 30 days (refetched as your trades fill).
 */
export const billingAtom = BluechipApiClient.query("billing", "mine", {
  reactivityKeys: [planReactivityKey, portfolioReactivityKey, liveReactivityKey]
})

/** Prices a purchase and prepares it for your passkey; nothing is paid until it's confirmed. */
export const checkoutAtom = BluechipApiClient.mutation("billing", "checkout")

/** Signs a prepared purchase with Face ID and sends it: the payment is pending until its receipt lands. */
export const payAtom = BluechipApiClient.runtime.fn(
  Effect.fnUntraced(function*(checkout: Checkout) {
    const client = yield* BluechipApiClient
    return yield* client.billing.confirm({
      params: { id: checkout.id },
      payload: { credential: yield* signWithPasskey(checkout.options) }
    })
  }),
  { reactivityKeys: [planReactivityKey] }
)
