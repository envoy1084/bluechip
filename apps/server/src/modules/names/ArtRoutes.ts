// The art ENS points to and the app shows: `/art/butterfly/<seed>.(png|svg)` and `/art/header/<seed>.(png|svg)`, drawn
// from the seed (an account's address, or with an agent's lane) by the domain's art, the same as the app's canvases.
// The same seed is always the same image, so each answer is cached for a year by browsers and CDNs, and a PNG once
// rendered (resvg, from the SVG) is kept in Valkey for a day.
import { avatarSvg, headerSvg, isArtSeed } from "@bluechip/domain/art/Art"
import { Resvg } from "@resvg/resvg-js"
import * as Effect from "effect/Effect"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as Layer from "effect/Layer"
import * as Redis from "effect/persistence/Redis"
import { VALKEY_PREFIX } from "../../platform/valkey/Valkey.ts"

const KINDS = { butterfly: avatarSvg, header: headerSvg } as const

const CACHED_SECONDS = 24 * 60 * 60

const IMMUTABLE = { "cache-control": "public, max-age=31536000, immutable", "access-control-allow-origin": "*" }

/** The art routes. */
export const ArtRoutes = Layer.effectDiscard(Effect.gen(function*() {
  const router = yield* HttpRouter.HttpRouter
  const redis = yield* Redis.Redis

  const render = Effect.fnUntraced(function*(svg: string, key: string) {
    const cached = yield* redis.send<string | null>("GET", key).pipe(Effect.orElseSucceed(() => null))
    if (cached !== null) return Buffer.from(cached, "base64")
    const png = new Resvg(svg).render().asPng()
    yield* redis.send("SET", key, Buffer.from(png).toString("base64"), "EX", String(CACHED_SECONDS)).pipe(
      Effect.ignore
    )
    return png
  })

  for (const kind of Object.keys(KINDS) as Array<keyof typeof KINDS>) {
    yield* router.add(
      "GET",
      `/art/${kind}/:file`,
      Effect.gen(function*() {
        const { file } = yield* HttpRouter.params
        const match = /^(.+)\.(png|svg)$/.exec(file ?? "")
        const seed = match?.[1]?.toLowerCase()
        if (match === null || seed === undefined || !isArtSeed(seed)) return HttpServerResponse.empty({ status: 404 })

        const svg = KINDS[kind](seed)
        if (match[2] === "svg") {
          return HttpServerResponse.text(svg, { contentType: "image/svg+xml", headers: IMMUTABLE })
        }
        const png = yield* render(svg, `${VALKEY_PREFIX}art:${kind}:${seed}`)
        return HttpServerResponse.uint8Array(png, { contentType: "image/png", headers: IMMUTABLE })
      })
    )
  }
}))
