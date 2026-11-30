import { createFileRoute } from "@tanstack/react-router"
import type { ReactNode } from "react"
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

function Shown({ name, use, children }: Readonly<{ name: string; use: string; children: ReactNode }>) {
  return (
    <figure className="grid gap-3">
      <figcaption className="grid gap-0.5">
        <b className="text-body font-semibold">{name}</b>
        <span className="text-body-sm text-g-600">{use}</span>
      </figcaption>
      {/* No rounding or clipping here: the capture takes the frame exactly as drawn. */}
      <div className="w-fit max-w-full overflow-x-auto shadow-e3">{children}</div>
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
      intro="What a shared bluechip link shows, at 1200 × 630, the profile images on X, and the icons the web app installs with. Run node scripts/bin.ts og to render them into the web app, and commit the PNGs."
    >
      <KitSection
        name="Link previews"
        purpose="The Open Graph image each kind of page shares with: the landing's by default, a section's own where it has one."
        source="apps/uikit/src/pages/social/cards.tsx, sectionCards.tsx"
        usedIn={["apps/web/public/og (pageHead's social image)"]}
      >
        <Shown name="Default" use="The landing and every page without its own image">
          <DefaultCard />
        </Shown>
        <Shown name="Paper money" use="Every page of paper.bluechip.markets">
          <PaperCard />
        </Shown>
        <Shown name="Agents" use="Agents, a new agent, an agent's page">
          <AgentsCard />
        </Shown>
        <Shown name="Automations" use="Automations and their pages">
          <AutomationsCard />
        </Shown>
        <Shown name="Assistant" use="The assistant's chat and its memory">
          <AssistantCard />
        </Shown>
        <Shown name="Safety" use="Security settings and account recovery">
          <SafetyCard />
        </Shown>
        <Shown name="Legal" use="Terms, privacy policy and risk disclosure">
          <LegalCard />
        </Shown>
      </KitSection>
      <KitSection
        name="X profile"
        purpose="The header and the picture of bluechip's profile on X, with other headers to choose from."
        source="apps/uikit/src/pages/social/xHeaders.tsx, xProfile.tsx"
        usedIn={["apps/web/public/brand"]}
      >
        <Shown name="X header" use="The profile header on X, 1500 × 500 (the picture covers its bottom left)">
          <XHeader />
        </Shown>
        <Shown name="X header: butterflies" use="Another header to choose from, 1500 × 500">
          <XHeaderButterflies />
        </Shown>
        <Shown name="X header: market" use="Another header to choose from, 1500 × 500">
          <XHeaderMarket />
        </Shown>
        <Shown name="X header: blue" use="Another header to choose from, 1500 × 500">
          <XHeaderBlue />
        </Shown>
        <Shown name="X header: tickers" use="Another header to choose from, 1500 × 500">
          <XHeaderTickers />
        </Shown>
        <Shown name="X header: agent" use="Another header to choose from, 1500 × 500">
          <XHeaderAgent />
        </Shown>
        <Shown name="X header: garden" use="Another header to choose from, 1500 × 500">
          <XHeaderGarden />
        </Shown>
        <Shown name="X profile picture" use="The profile picture on X, 400 × 400, cropped to a circle">
          <XAvatar />
        </Shown>
      </KitSection>
      <KitSection
        name="App icons"
        purpose="The manifest's icons, Apple's touch icon and the favicon's sizes, at their real pixel sizes."
        source="apps/uikit/src/pages/social/appIcons.tsx"
        usedIn={["apps/web/public"]}
      >
        <AppIcons />
      </KitSection>
    </KitPage>
  )
}
