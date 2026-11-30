import { BluechipApi } from "@bluechip/domain/Api"
import { adminCookie, CurrentAdmin } from "@bluechip/domain/Auth"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as HttpEffect from "effect/http/HttpEffect"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import { AppConfig } from "../../config/AppConfig.ts"
import { AdminAuth } from "./AdminAuth.ts"
import { AdminPasskeys, type AdminSignIn } from "./AdminPasskeys.ts"

// Admins' enrollment and sign-in with their own passkeys: each signed-in answer sets the `bluechip_admin` cookie.
export const AdminAuthHandlers = HttpApiBuilder.group(
  BluechipApi,
  "adminAuth",
  Effect.fn(function*(handlers) {
    const config = yield* AppConfig
    const auth = yield* AdminAuth
    const passkeys = yield* AdminPasskeys

    const setCookie = Effect.fn("AdminAuth.setCookie")(function*(signIn: AdminSignIn) {
      yield* HttpApiBuilder.securitySetCookie(adminCookie, signIn.token, {
        path: "/",
        sameSite: "strict",
        secure: config.env === "production",
        expires: DateTime.toDateUtc(signIn.expiresAt)
      })
      return signIn.admin
    })

    return handlers.handleAll({
      enrollOptions: ({ payload }) => passkeys.enrollOptions(payload.code),
      enroll: ({ payload }) =>
        passkeys.enroll(payload.code, payload.challengeId, payload.credential).pipe(Effect.flatMap(setCookie)),
      signInOptions: () => passkeys.signInOptions,
      signIn: ({ payload }) => passkeys.signIn(payload.challengeId, payload.credential).pipe(Effect.flatMap(setCookie)),
      me: () => CurrentAdmin.use(auth.profile),
      signOut: Effect.fn(function*() {
        const request = yield* HttpServerRequest.HttpServerRequest
        const token = request.cookies[adminCookie.key]
        if (token !== undefined) yield* auth.revoke(token)
        yield* HttpEffect.appendPreResponseHandler((_request, response) =>
          Effect.succeed(HttpServerResponse.expireCookieUnsafe(response, adminCookie.key, { path: "/" }))
        )
      })
    })
  })
)
