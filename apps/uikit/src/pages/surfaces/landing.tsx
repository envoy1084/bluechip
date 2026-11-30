import type { ReactNode } from "react"
import { InContext, KitPage, KitSection, UsageNote } from "../../kit/Page.tsx"
import { StateSwitch } from "../../kit/StateSwitch.tsx"
import { Assistant, Faq, FinalCta, LandingFooter } from "./landing/Closing.tsx"
import { HelpArticle, HelpIndex, LegalPage } from "./landing/Help.tsx"
import { AgentsShowcase, Automations } from "./landing/Product.tsx"
import { Safety } from "./landing/Safety.tsx"
import { Hero, HowItWorks, LandingNav, TickerBand } from "./landing/Top.tsx"

/** The landing at `/`, whole, in the order `LandingScreen` stacks it. */
function Landing({ signedIn = false }: { readonly signedIn?: boolean }) {
  return (
    <div className="bg-white text-ink">
      <LandingNav signedIn={signedIn} />
      <Hero />
      <TickerBand />
      <HowItWorks />
      <AgentsShowcase />
      <Automations />
      <Safety />
      <Assistant />
      <Faq />
      <FinalCta />
      <LandingFooter />
    </div>
  )
}

/** One landing section, on its own, at page width. */
function Part({ name, purpose, source, when, children }: {
  readonly name: string
  readonly purpose: string
  readonly source: string
  readonly when: string
  readonly children: ReactNode
}) {
  return (
    <KitSection name={name} purpose={purpose} source={source} usedIn={["landing"]}>
      <InContext frame="page">{children}</InContext>
      <UsageNote when={when} />
    </KitSection>
  )
}

export function LandingPage() {
  return (
    <KitPage
      title="Landing and help"
      intro="The public pages: the landing at /, the help center and the legal pages, as the web app's landing, help and legal features lay them out. Prices, agents and activity on them are examples, as the site itself says."
    >
      <KitSection
        name="Screen"
        purpose="The landing: the bar, the hero, the stocks, how it works, the agents, automations, safety, the assistant, questions, the last word and the footer. On the site, sections rise in as they scroll into view and the band of stocks drifts past; here they hold still."
        source="@bluechip/ui/motion/halftone"
        usedIn={["landing"]}
      >
        <StateSwitch
          label="Landing"
          states={[
            {
              label: "Signed out",
              render: () => (
                <InContext frame="page">
                  <Landing />
                </InContext>
              )
            },
            {
              label: "Signed in",
              render: () => (
                <InContext frame="page">
                  <Landing signedIn />
                </InContext>
              )
            },
            {
              label: "Phone",
              render: () => (
                <InContext frame="phone" className="overflow-hidden p-0">
                  <Landing />
                </InContext>
              )
            }
          ]}
        />
      </KitSection>

      <Part
        name="Landing nav"
        purpose="The bar over the page: the lockup, the sections, then Sign in and Get started, or Open bluechip for someone signed in. It frosts once the page scrolls."
        source="@bluechip/ui/bluechip/logo"
        when="Only on the landing. Links into the app go through the app's own site while the landing runs alone."
      >
        <StateSwitch
          states={[
            { label: "Signed out", render: () => <LandingNav /> },
            { label: "Signed in", render: () => <LandingNav signedIn /> }
          ]}
        />
      </Part>

      <Part
        name="Hero"
        purpose="The first screen, edge to edge: the warp (the halftone scene bluechip plays when a trade leaves) behind the promise and the way in."
        source="@bluechip/ui/motion/halftone"
        when="Once, at the top. The promise is two short lines, the second in blue."
      >
        <Hero />
      </Part>

      <Part
        name="Ticker band"
        purpose="Every stock bluechip trades, drifting past under the hero. Hovering holds it; reduced motion keeps it still."
        source="@bluechip/ui/bluechip/ticker-chip"
        when="Once, under the hero, from the ticker list the app trades."
      >
        <TickerBand />
      </Part>

      <Part
        name="How it works"
        purpose="Four steps from arriving to an agent at work, each on a plate with its pixel object."
        source="@bluechip/ui/illustrations/illustration"
        when="Right after the stocks."
      >
        <HowItWorks />
      </Part>

      <Part
        name="Agents showcase"
        purpose="The four agents bluechip makes, each with its object, its promise and its rule, beside a feed of agents at work."
        source="@bluechip/ui/bluechip/activity-item"
        when="After the limits. The templates come from the template picker's list."
      >
        <AgentsShowcase />
      </Part>

      <Part
        name="Automations sentence"
        purpose="Automations as the sentence the editor writes: When, if, then, each in its own colour, with the outcome; a trigger picks the example."
        source="@bluechip/ui/bluechip/status-pill"
        when="After the agents. On the site it moves through one example per trigger while it's on screen."
      >
        <Automations />
      </Part>

      <Part
        name="Safety cards"
        purpose="Why it's safe: each guarantee something the app or the chain does today, its object, the guarantee in a line, and how it looks in the app."
        source="@bluechip/ui/bluechip/status-pill"
        when="Write only what the app does today."
      >
        <Safety />
      </Part>

      <Part
        name="Assistant section"
        purpose="The assistant: a chat that plays out to a drafted agent, and the same bluechip in Telegram with an approval."
        source="@bluechip/ui/bluechip/agent-draft-card"
        when="After safety. Nothing is signed in a chat, and it says so."
      >
        <Assistant />
      </Part>

      <Part
        name="FAQ"
        purpose="Short answers to what people ask first, the first one open; closed answers stay in the page for find in page."
        source="@bluechip/ui/components/accordion"
        when="Near the end; the same questions go to search engines as structured data."
      >
        <Faq />
      </Part>

      <Part
        name="Final call"
        purpose="The last word on a panel of brand blue, with the butterflies, one per agent, in white halftone beside the way in."
        source="@bluechip/ui/motion/halftone"
        when="Once, before the footer. On the site the line resolves out of glyphs as it arrives."
      >
        <FinalCta />
      </Part>

      <Part
        name="Landing footer"
        purpose="The sections again, the way into an account, the help center and the legal pages."
        source="@bluechip/ui/bluechip/logo"
        when="At the foot of the landing."
      >
        <LandingFooter />
      </Part>

      <Part
        name="Help index"
        purpose="The help center: every article on its shelf, each a card with what it answers."
        source="@bluechip/ui/bluechip/logo"
        when="At /help, prerendered and indexed. Each article is a Markdown file in content/help/."
      >
        <HelpIndex />
      </Part>

      <Part
        name="Help article"
        purpose="One article: the shelves beside it, the breadcrumb, its sections with their anchors (as the assistant cites them), what's on the page, and the previous and next."
        source="@bluechip/ui/icons/icon"
        when="At /help/<slug>. Write only what the app does today."
      >
        <HelpArticle />
      </Part>

      <Part
        name="Legal page"
        purpose="The terms, the risk disclosure and the privacy policy: the onboarding frame, wide, with one readable column of headed sections and when it was last updated."
        source="@bluechip/ui/bluechip/logo"
        when="At /legal/terms, /legal/risk and /legal/privacy, linked from the welcome page and every footer."
      >
        <LegalPage />
      </Part>
    </KitPage>
  )
}
