/**
 * Paying for a plan: your billing (the plan in force, what's next, your payments), and a purchase prepared for your
 * passkey, then sent once it signs (`confirm`). The payment lands as `PlanPaid`, and the plan follows.
 *
 * @since 0.0.0
 */
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as Schema from "effect/Schema"
import { Authentication } from "../Auth.ts"
import { Billing, Checkout, PaidPlan, Payment } from "../billing/Billing.ts"
import { Conflict, InsufficientCash, NotFound, SignatureRejected, Unavailable } from "../Errors.ts"
import { RequestId, SigningRequestId } from "../Ids.ts"
import { BillingPeriod } from "../plans/Prices.ts"
import { AuthenticationCredential } from "../WebAuthn.ts"

/**
 * @stability unstable
 * @category groups
 * @since 0.0.0
 */
export class BillingApi extends HttpApiGroup.make("billing").add(
  HttpApiEndpoint.get("mine", "/billing", {
    success: Billing
  }),
  HttpApiEndpoint.post("checkout", "/billing/checkout", {
    payload: Schema.Struct({ requestId: RequestId, plan: PaidPlan, period: BillingPeriod }),
    success: Checkout,
    /**
     * `Conflict`: `paymentPending` (a payment for a plan is still on its way) or `requestIdReused` (the request id
     * was used for another plan, period, or a payment already sent).
     */
    error: [Conflict, InsufficientCash, Unavailable]
  }),
  HttpApiEndpoint.post("confirm", "/billing/checkout/:id/confirm", {
    params: { id: SigningRequestId },
    payload: Schema.Struct({ credential: AuthenticationCredential }),
    success: Payment,
    error: [NotFound, Conflict, SignatureRejected, Unavailable]
  })
).middleware(Authentication) {}
