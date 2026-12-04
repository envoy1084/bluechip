// ERC-8004's endpoint domain verification: an agent's web endpoint is its profile on bluechip's site, so the site proves
// it hosts every listed agent by serving `/.well-known/agent-registration.json` with their registrations. The web's
// Caddy proxies that one path here.
import * as Effect from "effect/Effect"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as Layer from "effect/Layer"
import { Erc8004Listings } from "./Erc8004Listings.ts"

/** The `/.well-known/` routes. */
export const WellKnownRoutes = Layer.effectDiscard(Effect.gen(function*() {
  const router = yield* HttpRouter.HttpRouter
  const listings = yield* Erc8004Listings

  yield* router.add(
    "GET",
    "/.well-known/agent-registration.json",
    Effect.gen(function*() {
      const registrations = yield* listings.domainRegistrations
      return yield* HttpServerResponse.json({ registrations }, {
        headers: { "cache-control": "public, max-age=300", "access-control-allow-origin": "*" }
      })
    })
  )
}))
