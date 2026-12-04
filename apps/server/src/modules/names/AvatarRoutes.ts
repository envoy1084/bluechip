// A name's avatar, for the app to show beside it: `/art/ens/<name>`. The web app loads images only from itself and the
// server (its Content-Security-Policy), so an outside name's avatar comes through here. A bluechip name's is our own
// art, so it redirects there; any other's is ENS's own avatar service's (one fixed host, so nothing an ENS record says
// can make the server fetch elsewhere), checked to be an image under 2 MB and kept in Valkey for a day, and a name
// without one is remembered for an hour. The app falls back to the address's butterfly on a 404.
import { normalizeName } from "@bluechip/chain/ens/Handle"
import { NAME_PARENT } from "@bluechip/domain/names/Name"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Redis from "effect/persistence/Redis"
import { VALKEY_PREFIX } from "../../platform/valkey/Valkey.ts"
import { NameRegistry } from "./NameRegistry.ts"

const FOUND_SECONDS = 24 * 60 * 60
const MISSING_SECONDS = 60 * 60
const MAX_BYTES = 2 * 1024 * 1024
const FETCH_TIMEOUT = Duration.seconds(3)
const MISSING = "-"

// An image served from here never runs anything, whatever it holds (an SVG's scripts included).
const IMAGE_HEADERS = {
  "cache-control": "public, max-age=3600",
  "access-control-allow-origin": "*",
  "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
  "x-content-type-options": "nosniff"
}

const ownPath = (url: string): string => {
  const path = /^https?:\/\/[^/]+(\/art\/(?:butterfly|header)\/[^/?#]+)$/.exec(url)?.[1]
  return path ?? url
}

/** The avatar route. */
export const AvatarRoutes = Layer.effectDiscard(Effect.gen(function*() {
  const router = yield* HttpRouter.HttpRouter
  const redis = yield* Redis.Redis
  const registry = yield* NameRegistry
  const http = yield* HttpClient.HttpClient

  // ENS's avatar service for an outside name: the image's type and bytes, or `null` without one.
  const outside = Effect.fnUntraced(function*(name: string) {
    const response = yield* http.get(
      `https://metadata.ens.domains/${registry.network}/avatar/${encodeURIComponent(name)}`
    ).pipe(Effect.timeout(FETCH_TIMEOUT))
    const type = response.headers["content-type"]?.split(";")[0]?.trim() ?? ""
    if (response.status !== 200 || !type.startsWith("image/")) return null
    const bytes = new Uint8Array(yield* response.arrayBuffer)
    return bytes.byteLength > MAX_BYTES ? null : { type, bytes }
  })

  yield* router.add(
    "GET",
    "/art/ens/:name",
    Effect.gen(function*() {
      const { name: raw = "" } = yield* HttpRouter.params
      const name = normalizeName(decodeURIComponent(raw))
      if (name === null) return HttpServerResponse.empty({ status: 404 })

      if (name.endsWith(`.${NAME_PARENT}`)) {
        const record = yield* registry.get(name.slice(0, -(NAME_PARENT.length + 1))).pipe(Effect.option)
        const avatar = Option.flatten(record).pipe(Option.flatMapNullishOr((found) => found.texts["avatar"]))
        return Option.isSome(avatar) ?
          HttpServerResponse.empty({
            status: 302,
            // Our own art is on this server: sent there by its path, so the redirect stays on whichever origin asked.
            headers: { location: ownPath(avatar.value), "cache-control": "public, max-age=3600" }
          }) :
          HttpServerResponse.empty({ status: 404 })
      }

      const key = `${VALKEY_PREFIX}art:ens:${name}`
      const cached = yield* redis.send<string | null>("GET", key).pipe(Effect.orElseSucceed(() => null))
      const found = cached === MISSING ? null : cached !== null ?
        (() => {
          const [type = "", body = ""] = cached.split(",", 2)
          return { type, bytes: Buffer.from(body, "base64") }
        })() :
        yield* outside(name).pipe(Effect.orElseSucceed(() => null))

      if (cached === null) {
        const value = found === null ? MISSING : `${found.type},${Buffer.from(found.bytes).toString("base64")}`
        yield* redis.send("SET", key, value, "EX", String(found === null ? MISSING_SECONDS : FOUND_SECONDS)).pipe(
          Effect.ignore
        )
      }
      if (found === null) return HttpServerResponse.empty({ status: 404 })
      return HttpServerResponse.uint8Array(found.bytes, { contentType: found.type, headers: IMAGE_HEADERS })
    })
  )
}))
