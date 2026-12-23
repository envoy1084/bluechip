import { createFileRoute } from "@tanstack/react-router"
import { type ReactNode, useRef } from "react"
import { ExportActions } from "../kit/export/ExportActions.tsx"
import { KitPage, KitSection } from "../kit/Page.tsx"
import { AppIcons } from "../pages/social/appIcons.tsx"
import { DefaultCard, LegalCard, PaperCard } from "../pages/social/cards.tsx"
import { AgentsCard, AssistantCard, AutomationsCard, SafetyCard } from "../pages/social/sectionCards.tsx"
import {
  XHeaderAgent,
  XHeaderBlue,
  XHeaderButterflies,
  XHeaderGarden,
  XHeaderMarket,
  XHeaderTickers
} from "../pages/social/xHeaders.tsx"
import { XAvatar, XHeader } from "../pages/social/xProfile.tsx"

export const Route = createFileRoute("/social")({ component: KitSocial })

function Shown(
  { name, file, use, children }: Readonly<{ name: string; file: string; use: string; children: ReactNode }>
) {
  const holder = useRef<HTMLDivElement>(null)
  return (
    <figure className="grid min-w-0 gap-3 [contain:inline-size]">
      <figcaption className="flex flex-wrap items-end justify-between gap-2">
        <span className="grid gap-0.5">
          <b className="text-body font-semibold">{name}</b>
          <span className="text-body-sm text-g-600">{use}</span>
        </span>
        <ExportActions name={file} source="page" target={holder} />
      </figcaption>
      {/* No rounding or clipping here: the capture takes the frame exactly as drawn. */}
      <div ref={holder} className="w-fit max-w-full overflow-x-auto shadow-e3">{children}</div>
    </figure>
  )
}

// The web app's link previews and icons at their real pixel sizes. `node scripts/bin.ts og` captures each
// `data-capture` element from this page into apps/web/public/, pinned to the viewport's corner, so the page around
// them never shows in an image.
function KitSocial() {
  return (
    <KitPage
      title="Social images"
      intro="Link previews and icons, rendered by node scripts/bin.ts og."
    >
      <KitSection
        name="Link previews"
        purpose="The image each page shares with."
        source="pages/social/cards.tsx"
        usedIn={["apps/web/public/og (pageHead's social image)"]}
      >
        <Shown name="Default" file="bluechip-og-default" use="The landing and every page without its own image">
          <DefaultCard />
        </Shown>
        <Shown name="Paper money" file="bluechip-og-paper" use="Every page of paper.bluechip.markets">
          <PaperCard />
        </Shown>
        <Shown name="Agents" file="bluechip-og-agents" use="Agents, a new agent, an agent's page">
          <AgentsCard />
        </Shown>
        <Shown name="Automations" file="bluechip-og-automations" use="Automations and their pages">
          <AutomationsCard />
        </Shown>
        <Shown name="Assistant" file="bluechip-og-assistant" use="The assistant's chat and its memory">
          <AssistantCard />
        </Shown>
        <Shown name="Safety" file="bluechip-og-safety" use="Security settings and account recovery">
          <SafetyCard />
        </Shown>
        <Shown name="Legal" file="bluechip-og-legal" use="Terms, privacy policy and risk disclosure">
          <LegalCard />
        </Shown>
      </KitSection>
      <KitSection
        name="X profile"
        purpose="bluechip's header and picture on X."
        source="pages/social/xHeaders.tsx"
        usedIn={["apps/web/public/brand"]}
      >
        <Shown
          name="X header"
          file="bluechip-x-header"
          use="The profile header on X, 1500 × 500 (the picture covers its bottom left)"
        >
          <XHeader />
        </Shown>
        <Shown
          name="X header: butterflies"
          file="bluechip-x-header-butterflies"
          use="Another header to choose from, 1500 × 500"
        >
          <XHeaderButterflies />
        </Shown>
        <Shown name="X header: market" file="bluechip-x-header-market" use="Another header to choose from, 1500 × 500">
          <XHeaderMarket />
        </Shown>
        <Shown name="X header: blue" file="bluechip-x-header-blue" use="Another header to choose from, 1500 × 500">
          <XHeaderBlue />
        </Shown>
        <Shown
          name="X header: tickers"
          file="bluechip-x-header-tickers"
          use="Another header to choose from, 1500 × 500"
        >
          <XHeaderTickers />
        </Shown>
        <Shown name="X header: agent" file="bluechip-x-header-agent" use="Another header to choose from, 1500 × 500">
          <XHeaderAgent />
        </Shown>
        <Shown name="X header: garden" file="bluechip-x-header-garden" use="Another header to choose from, 1500 × 500">
          <XHeaderGarden />
        </Shown>
        <Shown
          name="X profile picture"
          file="bluechip-x-avatar"
          use="The profile picture on X, 400 × 400, cropped to a circle"
        >
          <XAvatar />
        </Shown>
      </KitSection>
      <KitSection
        name="App icons"
        purpose="The icons the web app installs with."
        source="pages/social/appIcons.tsx"
        usedIn={["apps/web/public"]}
      >
        <div className="overflow-x-auto [contain:inline-size]">
          <AppIcons />
        </div>
      </KitSection>
    </KitPage>
  )
}
