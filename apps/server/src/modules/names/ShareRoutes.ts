// Link previews for profiles. The web app is static and renders profiles in the browser, so the bots that unfurl links
// (X, Telegram, Slack, Discord, iMessage) would read only the shell. The web's Caddy sends those bots' requests for
// `/u/<handle>` and `/agent/<label>` here (`/share/...`): a small page of Open Graph tags from the same profile the app
// shows, which sends a person who lands on it to the app. Its image (`/og/u/<handle>.png`, `/og/agent/<label>.png`)
// is a card of the profile's header and butterfly with its name, a line and bluechip's lockup, drawn in Inter.
import { isArtSeed, shareCardSvg, type ShareCardText } from "@bluechip/domain/art/Art"
import { rulesProse } from "@bluechip/domain/names/AgentName"
import { NAME_PARENT } from "@bluechip/domain/names/Name"
import type { AccountProfile } from "@bluechip/domain/names/Profile"
import { Resvg } from "@resvg/resvg-js"
import * as Effect from "effect/Effect"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Redis from "effect/persistence/Redis"
import { fileURLToPath } from "node:url"
import { AppConfig } from "../../config/AppConfig.ts"
import { VALKEY_PREFIX } from "../../platform/valkey/Valkey.ts"
import { AccountProfiles } from "./AccountProfiles.ts"
import { AgentNames } from "./AgentNames.ts"

// A card shows a name and a bio, which can change: kept ten minutes.
const CARD_CACHED_SECONDS = 10 * 60

// Inter, which the card is drawn in (resvg reads TrueType, not the web app's woff2).
const FONT = {
  fontFiles: ["Inter-Medium.ttf", "Inter-Bold.ttf"].map((file) =>
    fileURLToPath(new URL(`../../../assets/fonts/${file}`, import.meta.url))
  ),
  loadSystemFonts: false,
  defaultFontFamily: "Inter"
}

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

  const accountLine = (profile: AccountProfile) =>
    profile.bio ??
      (profile.agents.length === 0 ?
        `${profile.name} invests in stocks onchain with bluechip.` :
        `Invests with ${profile.agents.length} public ${profile.agents.length === 1 ? "agent" : "agents"} on bluechip.`)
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
          description: accountLine(profile),
          url,
          image: `${config.apiOrigin}/og/u/${encodeURIComponent(profile.handle)}.png`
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
            rulesProse(agent.can) :
            `An agent of ${agent.accountName}, trading within rules Base enforces.`,
          url,
          image: `${config.apiOrigin}/og/agent/${encodeURIComponent(agent.label)}.png`
        })),
        Effect.orElseSucceed(() => fallback(url))
      )
      return HttpServerResponse.text(page(preview), { contentType: "text/html; charset=utf-8", headers: PAGE_HEADERS })
    })
  )

  // Draws a card once a while (a bio or a name changes it), from Valkey in between.
  const cardPng = Effect.fnUntraced(function*(key: string, seed: string, text: ShareCardText) {
    const cached = yield* redis.send<string | null>("GET", key).pipe(Effect.orElseSucceed(() => null))
    if (cached !== null) return Buffer.from(cached, "base64")
    const png = new Resvg(shareCardSvg(seed, text), { font: FONT }).render().asPng()
    yield* redis.send("SET", key, Buffer.from(png).toString("base64"), "EX", String(CARD_CACHED_SECONDS)).pipe(
      Effect.ignore
    )
    return png
  })
  const pngOf = (png: Uint8Array) =>
    HttpServerResponse.uint8Array(png, {
      contentType: "image/png",
      headers: { "cache-control": `public, max-age=${CARD_CACHED_SECONDS}`, "access-control-allow-origin": "*" }
    })
  const nameIn = (file: string | undefined) => /^(.+)\.png$/.exec(decodeURIComponent(file ?? ""))?.[1]?.toLowerCase()

  yield* router.add(
    "GET",
    "/og/u/:file",
    Effect.gen(function*() {
      const handle = nameIn((yield* HttpRouter.params).file)
      if (handle === undefined) return HttpServerResponse.empty({ status: 404 })
      const profile = yield* profiles.profile(handle).pipe(Effect.option)
      if (Option.isNone(profile)) return HttpServerResponse.empty({ status: 404 })
      const seed = seedOf(profile.value.avatar) ?? profile.value.account.toLowerCase()
      return pngOf(
        yield* cardPng(`${VALKEY_PREFIX}art:card:u:${handle}`, seed, {
          label: profile.value.handle,
          parent: `.${NAME_PARENT}`,
          line: accountLine(profile.value)
        })
      )
    })
  )

  yield* router.add(
    "GET",
    "/og/agent/:file",
    Effect.gen(function*() {
      const label = nameIn((yield* HttpRouter.params).file)
      if (label === undefined) return HttpServerResponse.empty({ status: 404 })
      const agent = yield* agentNames.profile(label).pipe(Effect.option)
      const seed = Option.isNone(agent) ? null : seedOf(agent.value.avatar)
      if (Option.isNone(agent) || seed === null) return HttpServerResponse.empty({ status: 404 })
      return pngOf(
        yield* cardPng(`${VALKEY_PREFIX}art:card:agent:${label}`, seed, {
          label: label.slice(0, label.indexOf(".")),
          parent: `.${agent.value.accountName}`,
          line: `An agent of ${agent.value.accountName}`
        })
      )
    })
  )
}))
