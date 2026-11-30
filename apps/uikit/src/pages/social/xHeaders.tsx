import { AgentAvatar } from "@bluechip/ui/bluechip/agent-avatar"
import { LogoMark } from "@bluechip/ui/bluechip/logo"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { Icon } from "@bluechip/ui/icons/icon"
import { cn } from "@bluechip/ui/lib/cn"
import { Halftone } from "@bluechip/ui/motion/halftone"
import type { ReactNode } from "react"
import { BigTicker, Capture, Headline, Lede } from "./frame.tsx"

// Other X headers to choose from, each 1500×500 with the same safe area as `XHeader`: words high on the left, the
// bottom left (under the profile picture) empty.

function Header({ name, className, children }: Readonly<{ name: string; className?: string; children: ReactNode }>) {
  return (
    <Capture capture={`brand/x-header-${name}`} width={1500} height={500} className={className}>{children}</Capture>
  )
}

function Words(
  { title, lede, tone = "light", width = 760 }: Readonly<{
    title: ReactNode
    lede: string
    tone?: "light" | "dark"
    width?: number
  }>
) {
  return (
    <div className="relative grid h-full content-center gap-5 pb-[150px] pl-[120px]" style={{ width }}>
      <Headline className={cn("text-[64px]", tone === "dark" && "text-white")}>{title}</Headline>
      <Lede className={cn("text-[23px]", tone === "dark" && "text-white/80")}>{lede}</Lede>
    </div>
  )
}

/** Base's butterflies in halftone: the most "Base" of the set. */
export function XHeaderButterflies() {
  return (
    <Header name="butterflies" className="bg-[linear-gradient(90deg,#fff_35%,var(--color-blue-50))]">
      <Halftone
        scene="butterflies"
        cell={9}
        still
        interactive={false}
        className="absolute top-[70px] right-0 h-[500px] w-[820px]"
      />
      <Words
        title={
          <>
            Agents trade stocks.<br />
            <span className="text-blue">You set the limits.</span>
          </>
        }
        lede="AI agents trade tokenized US stocks on Base, inside limits you lock with Face ID."
      />
    </Header>
  )
}

/** The market scene: a live chart's feel behind the words. */
export function XHeaderMarket() {
  return (
    <Header name="market" className="bg-white">
      <Halftone scene="market" cell={8} still interactive={false} className="absolute inset-y-0 right-0 w-[900px]" />
      <div className="absolute inset-y-0 left-[520px] w-[260px] bg-[linear-gradient(90deg,#fff,transparent)]" />
      <Words
        title={
          <>
            US stocks, onchain.<br />
            <span className="text-blue">Traded by your agents.</span>
          </>
        }
        lede="Tokenized stocks on Base, inside limits you lock with Face ID."
      />
    </Header>
  )
}

/** Brand blue, edge to edge: the boldest, and it frames the white chip of the profile picture. */
export function XHeaderBlue() {
  return (
    <Header
      name="blue"
      className="bg-[radial-gradient(120%_140%_at_20%_0%,var(--color-blue-hi)_0%,var(--color-blue)_45%,var(--color-blue-deep)_100%)]"
    >
      <div className="absolute top-1/2 right-[90px] size-[620px] -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(255,255,255,.2)_0%,rgba(255,255,255,.06)_45%,transparent_70%)]" />
      <LogoMark size={330} className="absolute top-1/2 right-[235px] -translate-y-1/2 text-white" />
      <Words
        tone="dark"
        title={
          <>
            Agents trade stocks.<br />
            You set the limits.
          </>
        }
        lede="AI agents trade tokenized US stocks on Base, inside limits you lock with Face ID."
      />
    </Header>
  )
}

const ROWS = [
  ["NVDA", "AAPL", "MSFT", "TSLA", "AMZN"],
  ["GOOGL", "META", "CRCL", "MSTR", "NVDA"],
  ["TSLA", "INTC", "AAPL", "SNDK", "GOOGL"],
  ["MSFT", "AMZN", "META", "NVDA", "CRCL"]
]

/** A wall of the stocks you can trade, tilted, every other row offset. */
export function XHeaderTickers() {
  return (
    <Header name="tickers" className="bg-white">
      <div className="absolute top-[34px] right-[-90px] grid rotate-[-8deg] gap-5">
        {ROWS.map((row, index) => (
          <div key={row.join()} className="flex gap-4" style={{ marginLeft: index % 2 === 0 ? 0 : 70 }}>
            {row.map((symbol) => <BigTicker key={symbol} symbol={symbol} />)}
          </div>
        ))}
      </div>
      <Words
        title={
          <>
            Your favourite stocks.<br />
            <span className="text-blue">Your agents' trades.</span>
          </>
        }
        lede="Tokenized US stocks on Base, traded inside limits you lock with Face ID."
      />
    </Header>
  )
}

/** The product itself: an agent card, its limits locked. */
export function XHeaderAgent() {
  return (
    <Header name="agent" className="bg-[radial-gradient(70%_130%_at_80%_50%,var(--color-blue-50)_0%,#fff_62%)]">
      <div className="absolute top-[56px] right-[100px] grid w-[540px] gap-6 rounded-[28px] bg-white p-8 shadow-e4">
        <div className="flex items-center gap-4">
          <AgentAvatar agentId="Tech picker" size="xl" />
          <div className="grid gap-1">
            <b className="text-[30px] leading-none font-semibold tracking-[-0.03em]">Tech picker</b>
            <span className="text-[19px] text-g-500">Trades the stocks you pick</span>
          </div>
          <StatusPill tone="positive" dot className="ml-auto scale-125">Trading</StatusPill>
        </div>
        <div className="flex gap-2.5">
          {["NVDA", "AAPL", "MSFT"].map((symbol) => (
            <TickerChip key={symbol} symbol={symbol} className="rounded-[9px] px-2.5 pt-[7px] pb-[5px] text-[19px]" />
          ))}
        </div>
        <div className="grid gap-3 border-t border-g-100 pt-5 text-[21px] text-g-700">
          <span className="flex justify-between">
            Up to a day<b className="font-semibold text-ink">$250</b>
          </span>
          <span className="flex justify-between">
            Asks you above<b className="font-semibold text-ink">$100</b>
          </span>
          <span className="flex items-center gap-2.5 font-medium text-blue">
            <Icon name="face-id" size={24} />Locked with Face ID
          </span>
        </div>
      </div>
      <Words
        width={820}
        title={
          <>
            Hire an agent.<br />
            <span className="text-blue">It trades for you.</span>
          </>
        }
        lede="Tokenized US stocks on Base, inside limits you lock with Face ID."
      />
    </Header>
  )
}

/** Growth: the garden scene, for a friendlier, longer-term feel. */
export function XHeaderGarden() {
  return (
    <Header name="garden" className="bg-[linear-gradient(180deg,#fff,var(--color-gain-wash))]">
      <Halftone scene="garden" cell={8} still interactive={false} className="absolute inset-y-0 right-0 w-[700px]" />
      <Words
        title={
          <>
            Let agents invest.<br />
            <span className="text-blue">Inside your limits.</span>
          </>
        }
        lede="Tokenized US stocks on Base, traded by AI agents you lock with Face ID."
      />
    </Header>
  )
}
