// Link previews for profiles. The web app is static and renders profiles in the browser, so the bots that unfurl links
// (X, Telegram, Slack, Discord, iMessage) would read only the shell. The web's Caddy sends those bots' requests for
// `/u/<handle>` and `/agent/<label>` here (`/share/...`): a small page of Open Graph tags from the same profile the app
// shows, which sends a person who lands on it to the app. Its image, `/og/<seed>.png`, is the profile's header with
// its butterfly, drawn from the seed like the rest of the art.
import { isArtSeed, shareCardSvg } from "@bluechip/domain/art/Art"
import { Resvg } from "@resvg/resvg-js"
import * as Effect from "effect/Effect"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as Layer from "effect/Layer"
import * as Redis from "effect/persistence/Redis"
import { AppConfig } from "../../config/AppConfig.ts"
import { VALKEY_PREFIX } from "../../platform/valkey/Valkey.ts"
import { AccountProfiles } from "./AccountProfiles.ts"
import { AgentNames } from "./AgentNames.ts"

const CARD_CACHED_SECONDS = 24 * 60 * 60

const escape = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")

// The seed in an art URL (`…/art/butterfly/<seed>.png`), which names the card.
const seedOf = (artUrl: string): string | null => {
  const seed = /\/art\/(?:butterfly|header)\/([^/.]+)\.(?:png|svg)$/.exec(artUrl)?.[1]?.toLowerCase()
  return seed !== undefined && isArtSeed(seed) ? seed : null
}

interface Preview {
  readonly title: string
  readonly description: string
  readonly url: string
  readonly image: string | null
}

const page = (preview: Preview) => {
  const title = escape(preview.title), description = escape(preview.description), url = escape(preview.url)
  const image = preview.image === null ?
    "" :
    `<meta property="og:image" content="${escape(preview.image)}">` +
    `<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">` +
    `<meta name="twitter:image" content="${escape(preview.image)}">`
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title>` +
    `<meta name="robots" content="noindex"><link rel="canonical" href="${url}">` +
    `<meta name="description" content="${description}">` +
    `<meta property="og:type" content="profile"><meta property="og:site_name" content="bluechip">` +
    `<meta property="og:title" content="${title}"><meta property="og:description" content="${description}">` +
    `<meta property="og:url" content="${url}"><meta name="twitter:card" content="summary_large_image">` +
    `<meta name="twitter:title" content="${title}"><meta name="twitter:description" content="${description}">` +
    `${image}<meta http-equiv="refresh" content="0; url=${url}"></head>` +
    `<body><a href="${url}">${title}</a></body></html>`
}

const PAGE_HEADERS = { "cache-control": "public, max-age=300" }

/** The link preview routes. */
export const ShareRoutes = Layer.effectDiscard(Effect.gen(function*() {
  const router = yield* HttpRouter.HttpRouter
  const redis = yield* Redis.Redis
  const config = yield* AppConfig
  const profiles = yield* AccountProfiles
  const agentNames = yield* AgentNames

  const card = (seed: string) => `${config.apiOrigin}/og/${seed}.png`
  const fallback = (url: string): Preview => ({
    title: "bluechip",
    description: "Stocks onchain, with agents that trade within rules Base enforces.",
    url,
    image: null
  })

  yield* router.add(
    "GET",
    "/share/u/:handle",
    Effect.gen(function*() {
      const { handle = "" } = yield* HttpRouter.params
      const url = `${config.publicOrigin}/u/${encodeURIComponent(handle)}`
      const preview = yield* profiles.profile(handle).pipe(
        Effect.map((profile): Preview => ({
          title: `${profile.name} on bluechip`,
          description: profile.bio ??
            (profile.agents.length === 0 ?
              `${profile.name} invests in stocks onchain with bluechip.` :
              `${profile.name} invests with ${profile.agents.length} public ${
                profile.agents.length === 1 ? "agent" : "agents"
              } on bluechip.`),
          url,
          image: seedOf(profile.avatar) === null ? null : card(seedOf(profile.avatar)!)
        })),
        Effect.orElseSucceed(() => fallback(url))
      )
      return HttpServerResponse.text(page(preview), { contentType: "text/html; charset=utf-8", headers: PAGE_HEADERS })
    })
  )

  yield* router.add(
    "GET",
    "/share/agent/:label",
    Effect.gen(function*() {
      const { label = "" } = yield* HttpRouter.params
      const url = `${config.publicOrigin}/agent/${encodeURIComponent(label)}`
      const preview = yield* agentNames.profile(label).pipe(
        Effect.map((agent): Preview => ({
          title: `${agent.name} on bluechip`,
          description: agent.public && agent.can.length > 0 ?
            agent.can.join(" ") :
            `An agent of ${agent.accountName}, trading within rules Base enforces.`,
          url,
          image: seedOf(agent.avatar) === null ? null : card(seedOf(agent.avatar)!)
        })),
        Effect.orElseSucceed(() => fallback(url))
      )
      return HttpServerResponse.text(page(preview), { contentType: "text/html; charset=utf-8", headers: PAGE_HEADERS })
    })
  )

  yield* router.add(
    "GET",
    "/og/:file",
    Effect.gen(function*() {
      const { file } = yield* HttpRouter.params
      const seed = /^(.+)\.png$/.exec(file ?? "")?.[1]?.toLowerCase()
      if (seed === undefined || !isArtSeed(seed)) return HttpServerResponse.empty({ status: 404 })

      const key = `${VALKEY_PREFIX}art:card:${seed}`
      const cached = yield* redis.send<string | null>("GET", key).pipe(Effect.orElseSucceed(() => null))
      const png = cached !== null ? Buffer.from(cached, "base64") : new Resvg(shareCardSvg(seed)).render().asPng()
      if (cached === null) {
        yield* redis.send("SET", key, Buffer.from(png).toString("base64"), "EX", String(CARD_CACHED_SECONDS)).pipe(
          Effect.ignore
        )
      }
      return HttpServerResponse.uint8Array(png, {
        contentType: "image/png",
        headers: { "cache-control": "public, max-age=31536000, immutable", "access-control-allow-origin": "*" }
      })
    })
  )
}))
