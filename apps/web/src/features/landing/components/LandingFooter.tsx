import { Logo } from "@bluechip/ui/bluechip/logo"
import { Icon, type IconName } from "@bluechip/ui/icons/icon"
import { Link } from "@tanstack/react-router"
import { track } from "../../../lib/analytics.ts"
import { landingOnly } from "../../../lib/appUrl.ts"
import { network } from "../../../lib/network.ts"
import { SystemPulse } from "./SystemPulse.tsx"

// The app's bot: paper money's wherever the app is paper's, which the landing is until mainnet.
const TELEGRAM_BOT = network === "base" && !landingOnly ? "bluechip_market_bot" : "bluechip_paper_bot"

const SOCIALS: ReadonlyArray<
  {
    readonly site: "x" | "github" | "telegram" | "email"
    readonly label: string
    readonly href: string
    readonly icon: IconName
  }
> = [
  { site: "x", label: "bluechip on X", href: "https://x.com/bluechip_hq", icon: "x-logo" },
  { site: "github", label: "bluechip on GitHub", href: "https://github.com/envoy1084/bluechip", icon: "github" },
  { site: "telegram", label: "bluechip on Telegram", href: `https://t.me/${TELEGRAM_BOT}`, icon: "telegram" },
  { site: "email", label: "Email bluechip", href: "mailto:hello@bluechip.markets", icon: "mail" }
]

const link = "rounded-sm text-body-sm text-g-600 transition-colors duration-base hover:text-ink"

/** Where else bluechip is, the sections again with pricing, the help center and the legal pages. */
export function LandingFooter() {
  return (
    <footer className="border-t border-g-100 bg-g-50 px-4 pt-14 pb-10 sm:px-6">
      <div className="mx-auto grid max-w-[1200px] gap-10">
        <div className="flex flex-wrap justify-between gap-10">
          <div className="grid content-start gap-3">
            <Logo size={24} />
            <p className="max-w-[30ch] text-body-sm text-g-600">
              Agents that trade tokenized US stocks within your limits.
            </p>
            <ul aria-label="bluechip elsewhere" className="flex gap-1">
              {SOCIALS.map((social) => (
                <li key={social.label}>
                  <a
                    href={social.href}
                    {...(social.site === "email" ? {} : { target: "_blank", rel: "noreferrer" })}
                    aria-label={social.label}
                    onClick={() => track({ _tag: "social_link_clicked", site: social.site, section: "footer" })}
                    className="grid size-9 place-items-center rounded-full text-g-500 transition-colors duration-base hover:bg-g-100 hover:text-ink"
                  >
                    <Icon name={social.icon} size={18} />
                  </a>
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-wrap gap-x-16 gap-y-8">
            <nav aria-label="Product" className="grid content-start gap-2.5">
              <b className="text-label-sm font-semibold text-g-500">Product</b>
              <a href="/#how" className={link}>How it works</a>
              <a href="/#agents" className={link}>Agents</a>
              <a href="/#automations" className={link}>Automations</a>
              <Link to="/pricing" className={link}>Pricing</Link>
            </nav>
            <nav aria-label="Help" className="grid content-start gap-2.5">
              <b className="text-label-sm font-semibold text-g-500">Help</b>
              <Link to="/help" className={link}>Help center</Link>
              <Link to="/help/$slug" params={{ slug: "getting-started" }} className={link}>Getting started</Link>
              <Link to="/help/$slug" params={{ slug: "policies" }} className={link}>Agent rules</Link>
              <Link to="/help/$slug" params={{ slug: "fees-and-plans" }} className={link}>Fees and plans</Link>
              <Link to="/brand" className={link}>Brand</Link>
            </nav>
            <nav aria-label="Legal" className="grid content-start gap-2.5">
              <b className="text-label-sm font-semibold text-g-500">Legal</b>
              <Link to="/legal/terms" className={link}>Terms</Link>
              <Link to="/legal/risk" className={link}>Risk disclosure</Link>
              <Link to="/legal/privacy" className={link}>Privacy policy</Link>
            </nav>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-g-200/70 pt-6">
          <SystemPulse />
          <p className="max-w-[60ch] text-caption text-g-500">
            Not available to people in the United States. bluechip is not affiliated with Coinbase, Base or any token
            named BLUECHIP.
          </p>
        </div>
      </div>
    </footer>
  )
}
