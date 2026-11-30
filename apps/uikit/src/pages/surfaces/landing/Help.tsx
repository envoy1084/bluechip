// The help center and the legal pages (`HelpFrame`, `HelpIndexScreen`, `HelpArticleScreen` in `features/help/`,
// `LegalPage` in `features/legal/`), with a real article's sections from `content/help/recovery.md`.
import { Logo } from "@bluechip/ui/bluechip/logo"
import { buttonVariants } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { cn } from "@bluechip/ui/lib/cn"
import type { ReactNode } from "react"
import { OnboardingFrame } from "../account-frames/Onboarding.tsx"

const GROUPS: ReadonlyArray<{ readonly title: string; readonly articles: ReadonlyArray<readonly [string, string]> }> = [
  {
    title: "Getting started",
    articles: [
      ["Getting started", "Creating your account, who can use bluechip, adding cash and your first steps."],
      ["Paper money", "Test dollars at live prices: what's the same as real money, and what isn't."],
      ["Adding and withdrawing cash", "USDC on Base in and out, and when it arrives."],
      ["Gas", "Who pays gas, the gas budget, and when a trade waits for it."]
    ]
  },
  {
    title: "Your account",
    articles: [
      ["Portfolio and activity", "Your portfolio, how profit is counted, activity and the audit log."],
      ["Notifications", "Where they go, what you get by default and the morning digest."],
      ["Recovery", "Passkeys on other devices, a recovery key, and getting back in."]
    ]
  }
]

const SECTIONS: ReadonlyArray<readonly [anchor: string, heading: string, text: string]> = [
  [
    "a-recovery-key",
    "A recovery key",
    "Under Security, Set up a recovery key: a passkey on another device or a hardware key, kept for the day you lose every other passkey. It can't sign in to the app or move money; it can only ask for a recovery. Lock with Face ID saves it onchain."
  ],
  [
    "if-you-lose-every-passkey",
    "If you lose every passkey",
    "On a new device, open the recovery page and use your recovery key. It makes a passkey on this device and asks for a recovery, which waits 48 hours onchain. Once the 48 hours pass, use your recovery key again: this device's new passkey replaces the old ones."
  ],
  [
    "cancelling-a-recovery",
    "Cancelling a recovery",
    "Every recovery is announced on every channel: Someone asked to recover your account. Until the 48 hours pass, any signed-in device or Telegram can cancel it without Face ID, with Cancel recovery or /cancel_recovery."
  ]
]

/** The help center's page: the lockup and Help, the way into the app, the page, then the legal pages. */
function HelpFrame({ children }: { readonly children: ReactNode }) {
  const footerLink = "rounded-sm text-body-sm text-g-600 transition-colors duration-base hover:text-ink"
  return (
    <div className="flex flex-col bg-[radial-gradient(ellipse_70%_30%_at_50%_0%,var(--color-blue-50),transparent_70%),var(--color-canvas)] text-ink">
      <header className="border-b border-g-100 bg-white/80 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-[1200px] items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <Logo size={22} />
            <span aria-hidden className="h-4 w-px bg-g-200" />
            <a href="#help-index" className="rounded-sm text-label font-semibold text-g-600 hover:text-ink">Help</a>
          </div>
          <a href="#screen" className={buttonVariants({ size: "sm", variant: "secondary" })}>
            Open bluechip<Icon name="arrow-right" size={14} />
          </a>
        </div>
      </header>
      <main className="flex-1 px-4 pt-8 pb-16 sm:px-6 sm:pt-12">{children}</main>
      <footer className="border-t border-g-100 bg-g-50 px-4 py-8 sm:px-6">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-start justify-between gap-6">
          <nav aria-label="bluechip" className="flex flex-wrap gap-x-6 gap-y-2">
            {["bluechip", "Help", "Terms", "Risk disclosure", "Privacy policy"].map((label) => (
              <a key={label} href="#help-index" className={footerLink}>{label}</a>
            ))}
          </nav>
          <p className="max-w-[60ch] text-caption text-g-500">
            Not available to people in the United States. bluechip is not affiliated with Coinbase, Base or any token
            named BLUECHIP.
          </p>
        </div>
      </footer>
    </div>
  )
}

/** Every article on its shelf, each a card with what it answers. */
export function HelpIndex() {
  return (
    <HelpFrame>
      <div className="mx-auto grid max-w-[1000px] gap-12">
        <header className="grid gap-3">
          <h1 className="text-[clamp(32px,4.6vw,48px)] leading-[1.04] font-semibold tracking-[-0.04em]">Help</h1>
          <p className="max-w-[56ch] text-body-lg text-g-600">
            How bluechip works: your account and passkeys, AI agents and the rules they keep, automations, the
            assistant, adding cash, gas and recovery. Signed in, the assistant in Chat answers from these articles too.
          </p>
        </header>
        {GROUPS.map((group) => (
          <section key={group.title} aria-label={group.title} className="grid gap-4">
            <h2 className="text-title-2 font-semibold">{group.title}</h2>
            <ul className="grid gap-3 sm:grid-cols-2">
              {group.articles.map(([title, description]) => (
                <li key={title} className="grid">
                  <a
                    href="#help-article"
                    className="group grid content-start gap-1.5 rounded-lg bg-white p-5 shadow-e1 transition-shadow duration-base hover:shadow-e3"
                  >
                    <span className="flex items-center justify-between gap-3 text-title-3 font-semibold">
                      {title}
                      <Icon
                        name="arrow-right"
                        size={16}
                        aria-hidden
                        className="shrink-0 text-g-400 transition-transform duration-base ease-brand group-hover:translate-x-0.5 group-hover:text-blue"
                      />
                    </span>
                    <span className="text-body-sm text-g-600">{description}</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </HelpFrame>
  )
}

function OnThisPage() {
  return (
    <nav aria-label="On this page" className="grid gap-2">
      <span className="text-label-sm font-semibold text-g-500">On this page</span>
      <ul className="grid gap-1.5">
        {SECTIONS.map(([anchor, heading]) => (
          <li key={anchor}>
            <a href="#help-article" className="rounded-sm text-label text-g-600 hover:text-ink">{heading}</a>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/** An article: the shelves beside it, its sections with their anchors, what's on the page, and the next one. */
export function HelpArticle() {
  return (
    <HelpFrame>
      <div className="mx-auto grid max-w-[1200px] gap-10 lg:grid-cols-[210px_minmax(0,1fr)] xl:grid-cols-[210px_minmax(0,1fr)_190px]">
        <aside className="hidden lg:block">
          <nav aria-label="Help articles" className="grid content-start gap-6">
            {GROUPS.map((group) => (
              <div key={group.title} className="grid gap-1.5">
                <span className="px-2.5 text-label-sm font-semibold text-g-500">{group.title}</span>
                <ul className="grid gap-0.5">
                  {group.articles.map(([title]) => (
                    <li key={title}>
                      <a
                        href="#help-article"
                        aria-current={title === "Recovery" ? "page" : undefined}
                        className={cn(
                          "block rounded-md px-2.5 py-1.5 text-body-sm text-g-600 transition-colors duration-base",
                          "hover:bg-g-100/70 hover:text-ink aria-[current=page]:bg-blue-50 aria-[current=page]:font-medium aria-[current=page]:text-blue"
                        )}
                      >
                        {title}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </aside>
        <article className="grid max-w-[680px] content-start gap-8">
          <header className="grid gap-3">
            <nav aria-label="Breadcrumb">
              <ol className="flex flex-wrap items-center gap-1.5 text-label font-medium text-g-500">
                <li>
                  <a href="#help-index" className="rounded-sm hover:text-ink">Help</a>
                </li>
                <li className="flex items-center gap-1.5">
                  <Icon name="chevron-right" size={12} aria-hidden />
                  Your account
                </li>
              </ol>
            </nav>
            <h1 className="text-[clamp(28px,4vw,36px)] leading-[1.1] font-semibold tracking-[-0.035em] text-balance">
              Recovery
            </h1>
          </header>
          <div className="rounded-lg bg-white p-4 shadow-e1 xl:hidden">
            <OnThisPage />
          </div>
          <div className="grid gap-9">
            {SECTIONS.map(([anchor, heading, text]) => (
              <section key={anchor} aria-label={heading} className="grid gap-3">
                <h2 className="text-title-2 font-semibold">
                  <a href="#help-article" className="group/anchor rounded-sm">
                    {heading}
                    <span
                      aria-hidden
                      className="ml-2 text-g-300 opacity-0 transition-opacity group-hover/anchor:opacity-100"
                    >
                      #
                    </span>
                  </a>
                </h2>
                <div className="grid gap-3 text-body-lg text-g-700">
                  <p>{text}</p>
                </div>
              </section>
            ))}
          </div>
          <nav aria-label="More help" className="grid gap-3 border-t border-g-100 pt-6 sm:grid-cols-2">
            <a
              href="#help-article"
              className="grid gap-0.5 rounded-lg bg-white p-4 shadow-e1 transition-shadow duration-base hover:shadow-e3"
            >
              <span className="text-label-sm font-medium text-g-500">Previous</span>
              <span className="font-semibold">Notifications</span>
            </a>
            <a
              href="#help-article"
              className="grid gap-0.5 rounded-lg bg-white p-4 text-right shadow-e1 transition-shadow duration-base hover:shadow-e3"
            >
              <span className="text-label-sm font-medium text-g-500">Next</span>
              <span className="font-semibold">Analytics and privacy</span>
            </a>
          </nav>
        </article>
        <aside className="hidden xl:block">
          <OnThisPage />
        </aside>
      </div>
    </HelpFrame>
  )
}

const RISK = [
  [
    "You can lose money",
    "Stock prices go down as well as up. You can lose some or all of what you put in. Nothing on bluechip is a promise of returns, and nothing bluechip, its assistant or its agents say is investment advice."
  ],
  [
    "A tokenized stock is not the share",
    "Coinbase's tokenized stocks are tokens issued by Coinbase that track a company's share, with splits and dividends followed through a multiplier. You don't own the share itself."
  ],
  [
    "Your cash is USDC",
    "Your cash is USDC, a token issued by Circle that aims to be worth one dollar. It can lose that value, and Circle can freeze it."
  ]
] as const

/** A legal page: the onboarding frame, wide, with one readable column of headed sections. */
export function LegalPage() {
  return (
    <OnboardingFrame wide>
      <article className="grid w-full gap-6 text-left">
        <header className="grid gap-2">
          <span className="text-label-sm font-medium text-g-500">Last updated 27 Nov 2026</span>
          <h1 className="text-[28px] leading-[1.12] font-semibold tracking-[-0.035em]">Risk disclosure</h1>
          <p className="text-[15px] text-g-600">
            Investing can lose money, and doing it onchain with software agents adds risks of its own. Read this before
            you add cash.
          </p>
        </header>
        {RISK.map(([heading, body]) => (
          <section key={heading} className="grid gap-1.5">
            <h2 className="text-base font-semibold tracking-[-0.02em]">{heading}</h2>
            <p className="text-[14.5px] leading-relaxed text-g-600">{body}</p>
          </section>
        ))}
      </article>
    </OnboardingFrame>
  )
}
