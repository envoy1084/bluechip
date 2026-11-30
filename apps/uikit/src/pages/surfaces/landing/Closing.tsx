// The landing's end: the assistant with its chat and Telegram, the questions, the last word and the footer
// (`Assistant`, `ChatDemo`, `Faq`, `FinalCta`, `LandingFooter` in the web's landing feature).
import { AgentDraftCard } from "@bluechip/ui/bluechip/agent-draft-card"
import { Logo, LogoMark } from "@bluechip/ui/bluechip/logo"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@bluechip/ui/components/accordion"
import { buttonVariants } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { Illustration, type IllustrationName } from "@bluechip/ui/illustrations/illustration"
import { Halftone, type Palette } from "@bluechip/ui/motion/halftone"
import { LANDING_SECTIONS, SectionIntro } from "./Top.tsx"

const POINTS: ReadonlyArray<{ readonly art: IllustrationName; readonly text: string }> = [
  { art: "chat", text: "Drafts agents, automations and trades for you to review" },
  { art: "notebook", text: "Remembers what you tell it. You can delete any memory" },
  { art: "passkey", text: "Nothing is signed in a chat. Money moves only with Face ID" }
]

/** The chat that plays out on the site, at its end: the ask, the answer and the drafted agent. */
function ChatDemo() {
  return (
    <div aria-hidden className="grid content-start gap-4 rounded-2xl bg-white p-4 shadow-e4 sm:p-6">
      <div className="flex items-center gap-2 border-b border-g-100 pb-3">
        <LogoMark size={18} />
        <b className="text-body-sm font-semibold">Chat</b>
        <span className="ml-auto text-caption text-g-500">bluechip</span>
      </div>
      <div className="flex justify-end pl-[18%]">
        <p className="rounded-[16px_16px_4px_16px] bg-[linear-gradient(180deg,#f1f3f7,#eceff4)] px-3.5 py-[9px] text-[14.5px]">
          Buy $50 of Microsoft every Monday
        </p>
      </div>
      <div className="flex gap-2.5">
        <span className="grid size-7 shrink-0 place-items-center rounded-[9px] bg-[linear-gradient(180deg,#fff,#f1f3f8)] shadow-[inset_0_1px_0_#fff,0_0_0_1px_rgba(10,11,13,.08)]">
          <LogoMark size={15} />
        </span>
        <p className="pt-[3px] text-[14.5px] text-g-800">
          I can set that up as a Weekly buyer: $50 of Microsoft every Monday, and never more than $50 in a day. Here are
          its limits. Nothing runs until you lock them with Face ID.
        </p>
      </div>
      <div className="pl-[38px]">
        <AgentDraftCard
          agentId="Weekly buyer"
          name="Weekly buyer"
          detail="Buys Microsoft every Monday"
          can={["Buy Microsoft", "Spend up to $50 a day"]}
          never={["Send money out of your account", "Change its own limits"]}
          state="Not running yet"
          footer={
            <span className="surface-primary inline-flex h-[30px] items-center gap-1.5 rounded-sm px-[11px] text-label font-[550]">
              <Icon name="face-id" size={15} />Lock with Face ID
            </span>
          }
        />
      </div>
    </div>
  )
}

export function Assistant() {
  return (
    <section aria-label="Assistant" className="overflow-hidden bg-white px-4 py-20 sm:px-6">
      <div className="mx-auto grid max-w-[1200px] items-center gap-14 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div className="grid gap-8">
          <SectionIntro kicker="Assistant" title="Say what you want, in plain words">
            In the app or in Telegram.
          </SectionIntro>
          <ul className="grid gap-3.5">
            {POINTS.map((point) => (
              <li key={point.text} className="flex items-start gap-3.5">
                <span className="grid size-11 shrink-0 place-items-center rounded-[12px] bg-[linear-gradient(180deg,#fff,var(--color-blue-50))] shadow-[inset_0_0_0_1px_var(--color-info-line)]">
                  <Illustration name={point.art} size={28} aria-hidden />
                </span>
                <span className="pt-2.5 text-body text-g-700">{point.text}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="relative">
          <ChatDemo />
          <div className="relative mt-4 sm:absolute sm:-bottom-8 sm:-left-10 sm:mt-0 sm:w-[300px]">
            <div aria-hidden className="grid gap-2.5 rounded-xl bg-[#eef3f8] p-3 shadow-e4">
              <div className="flex items-center gap-2">
                <span className="grid size-7 place-items-center rounded-full bg-white shadow-hair">
                  <LogoMark size={15} />
                </span>
                <b className="text-label font-semibold">bluechip in Telegram</b>
              </div>
              <div className="grid gap-2 rounded-[14px_14px_14px_4px] bg-white p-3 text-label text-g-800 shadow-hair">
                <p className="grid gap-0.5">
                  <b className="font-semibold">Tech picker needs your approval</b>{" "}
                  Buy $250 of Apple. Approve or decline it with Face ID.
                </p>
                <span className="rounded-md bg-g-50 py-1.5 text-center text-label-sm font-semibold text-blue">
                  Review
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

export const QUESTIONS: ReadonlyArray<readonly [string, string]> = [
  [
    "Can an agent take my money?",
    "No. An agent can only trade the stocks you allow, inside its limits, and Base checks every trade it sends. It can never send money out of your account or change its own limits; changing them takes your Face ID."
  ],
  [
    "What are tokenized stocks?",
    "Coinbase's tokens on Base that track US stocks like Apple and Nvidia. bluechip prices each one with Chainlink's feed for it and trades it against USDC, your cash, on Aerodrome."
  ],
  [
    "What if I lose my phone?",
    "Passkeys synced by your phone's keychain work on your other devices. If you lose every one, your recovery key can recover the account on a new device after a 48-hour wait that you can cancel."
  ],
  [
    "Who can use bluechip?",
    "People outside the United States. Coinbase's tokenized stocks aren't offered to people in the US, so bluechip isn't either."
  ]
]

/** Short answers to what people ask first, the first one open. */
export function Faq() {
  return (
    <section aria-label="Questions" className="bg-white px-4 py-20 sm:px-6">
      <div className="mx-auto grid max-w-[1200px] items-start gap-10 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)]">
        <SectionIntro kicker="Questions" title="Good to know">
          Something else? Read the{" "}
          <a href="#help-index" className="font-medium text-blue hover:underline">help articles</a>, or ask the
          assistant once you're in.
        </SectionIntro>
        <Accordion defaultValue={[QUESTIONS[0]![0]]} className="shadow-e2">
          {QUESTIONS.map(([question, answer]) => (
            <AccordionItem key={question} value={question}>
              <AccordionTrigger>{question}</AccordionTrigger>
              <AccordionContent>{answer}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  )
}

// The halftone's inks turned inside out for the blue panel: the darker a cell, the closer to white.
const ON_BLUE: Palette = ["#4c76ff", "#7f9dff", "#c6d3ff", "#ffffff"]

/** The last word, on a panel of brand blue, with the butterflies in white halftone beside the way in. */
export function FinalCta() {
  return (
    <section aria-label="Get started" className="bg-white px-4 py-16 sm:px-6">
      <div className="relative mx-auto grid max-w-[1200px] items-center overflow-hidden rounded-[32px] bg-[radial-gradient(ellipse_80%_90%_at_80%_50%,var(--color-blue-hi),var(--color-blue)_55%,var(--color-blue-deep))] text-white shadow-e4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="relative z-10 grid justify-items-center gap-6 px-6 py-14 text-center sm:px-12 lg:justify-items-start lg:py-20 lg:text-left">
          <h2 className="max-w-[12ch] text-[clamp(38px,5.6vw,68px)] leading-[1] font-semibold tracking-[-0.05em]">
            Your agents are waiting.
          </h2>
          <p className="max-w-[34ch] text-body-lg text-blue-100">
            Make your account with Face ID in seconds. Add cash when you're ready.
          </p>
          <a href="#screen" className={buttonVariants({ size: "lg", variant: "secondary" })}>
            Get started<Icon name="arrow-right" size={16} />
          </a>
        </div>
        <div aria-hidden className="relative h-[260px] sm:h-[320px] lg:h-full lg:min-h-[440px]">
          <Halftone scene="butterflies" palette={ON_BLUE} cell={9} className="absolute inset-0 size-full" />
        </div>
      </div>
    </section>
  )
}

const LINK = "rounded-sm text-body-sm text-g-600 transition-colors duration-base hover:text-ink"

const NAVS: ReadonlyArray<readonly [string, ReadonlyArray<string>]> = [
  ["Product", LANDING_SECTIONS.map((section) => section.label)],
  ["Account", ["Get started or sign in", "Recover your account"]],
  ["Help", ["Help center", "Getting started", "Agent rules"]],
  ["Legal", ["Terms", "Risk disclosure", "Privacy policy"]]
]

/** The sections again, the way into an account, the help center and the legal pages. */
export function LandingFooter() {
  return (
    <footer className="border-t border-g-100 bg-g-50 px-4 pt-14 pb-10 sm:px-6">
      <div className="mx-auto flex max-w-[1200px] flex-wrap justify-between gap-10">
        <div className="grid content-start gap-3">
          <Logo size={24} />
          <p className="max-w-[30ch] text-body-sm text-g-600">
            Agents that trade tokenized US stocks within your limits.
          </p>
        </div>
        <div className="flex flex-wrap gap-x-16 gap-y-8">
          {NAVS.map(([title, links]) => (
            <nav key={title} aria-label={title} className="grid content-start gap-2.5">
              <b className="text-label-sm font-semibold text-g-500">{title}</b>
              {links.map((label) => <a key={label} href="#screen" className={LINK}>{label}</a>)}
            </nav>
          ))}
        </div>
      </div>
    </footer>
  )
}
