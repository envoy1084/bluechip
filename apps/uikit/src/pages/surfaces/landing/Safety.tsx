// The landing's safety section: each guarantee the app or the chain keeps today, with how it looks in the app
// (`Safety`, `SafetyVisuals` in the web's landing feature).
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { Illustration, type IllustrationName } from "@bluechip/ui/illustrations/illustration"
import { cn } from "@bluechip/ui/lib/cn"
import type { ReactNode } from "react"
import { SectionIntro } from "./Top.tsx"

// A made-up day of Chainlink's price, the band a trade must fill inside, and the trades made around it.
const PRICE = [62, 58, 60, 54, 57, 50, 52, 47, 49, 44, 46, 41, 43, 45, 40, 42, 38, 41, 37, 39]
const TRADES = [{ at: 3, off: 4, fills: true }, { at: 8, off: -5, fills: true }, { at: 12, off: 22, fills: false }, {
  at: 16,
  off: 3,
  fills: true
}]
const BAND = 9
const px = (index: number) => 12 + (index * 376) / (PRICE.length - 1)
const py = (value: number) => 18 + (value - 30) * 2.6
const line = (offset: number) =>
  PRICE.map((value, index) => `${index === 0 ? "M" : "L"}${px(index).toFixed(1)} ${py(value + offset).toFixed(1)}`)
    .join(" ")

/** Chainlink's price with the band a trade must fill inside: fills inside land, the one far outside is refused. */
function FairPriceChart() {
  const band = `${line(-BAND)} ${
    [...PRICE].reverse().map((value, index) =>
      `L${px(PRICE.length - 1 - index).toFixed(1)} ${py(value + BAND).toFixed(1)}`
    )
      .join(" ")
  } Z`
  return (
    <svg viewBox="0 0 400 150" className="block h-auto w-full" aria-hidden>
      <path d={band} className="fill-blue-100/70" />
      <path d={line(0)} className="fill-none stroke-blue" strokeWidth={2.2} strokeLinejoin="round" />
      {TRADES.map((trade) => {
        const x = px(trade.at), y = py((PRICE[trade.at] ?? 0) + trade.off)
        return trade.fills ?
          <circle key={trade.at} cx={x} cy={y} r={5} className="fill-gain stroke-white" strokeWidth={2} /> :
          (
            <g key={trade.at} className="stroke-loss" strokeWidth={2.2} strokeLinecap="round">
              <circle cx={x} cy={y} r={8} className="fill-loss-wash" strokeWidth={1.5} />
              <path d={`M${x - 3.5} ${y - 3.5}l7 7m0 -7l-7 7`} />
            </g>
          )
      })}
    </svg>
  )
}

const GUARANTEES: ReadonlyArray<
  {
    readonly art: IllustrationName
    readonly wash: string
    readonly title: string
    readonly text: string
    readonly proof: ReactNode
  }
> = [
  {
    art: "passkey",
    wash: "bg-[radial-gradient(circle_at_50%_60%,var(--color-blue-100),var(--color-blue-50)_70%)]",
    title: "Only your Face ID moves money",
    text: "Your passkeys own the account. No password, no seed phrase.",
    proof: <StatusPill tone="info" icon="face-id">Signed with Face ID</StatusPill>
  },
  {
    art: "fence",
    wash: "bg-[radial-gradient(circle_at_50%_60%,var(--color-loss-line),var(--color-loss-wash)_70%)]",
    title: "Limits hold onchain",
    text: "A trade past an agent's limits is refused by Base, not by a promise.",
    proof: <StatusPill tone="negative" icon="stop-sign">Blocked by Max in one stock</StatusPill>
  },
  {
    art: "scales",
    wash: "bg-[radial-gradient(circle_at_50%_60%,var(--color-info-line),var(--color-info-wash)_70%)]",
    title: "Fair prices, from Chainlink",
    text: "A trade too far from Chainlink's price doesn't happen.",
    proof: <FairPriceChart />
  },
  {
    art: "bell",
    wash: "bg-[radial-gradient(circle_at_50%_60%,var(--color-yellow-soft),var(--color-warn-wash)_70%)]",
    title: "You approve the big ones",
    text: "Over an agent's largest trade, it waits for you. Unanswered, it expires.",
    proof: <StatusPill tone="pending" dot="live">Waiting for your Face ID</StatusPill>
  },
  {
    art: "hourglass",
    wash: "bg-[radial-gradient(circle_at_50%_60%,var(--color-blue-100),var(--color-g-50)_70%)]",
    title: "Recovery waits 48 hours",
    text: "You're told everywhere, and can cancel from any device or Telegram.",
    proof: (
      <div className="grid w-full gap-3">
        <div className="h-2.5 rounded-full bg-[linear-gradient(90deg,var(--color-blue),var(--color-cerulean))]" />
        <ol className="grid grid-cols-3 text-label-sm text-g-600">
          <li>Your recovery key asks</li>
          <li className="text-center">Cancel any time, without Face ID</li>
          <li className="text-right">After 48 hours it can go through</li>
        </ol>
      </div>
    )
  },
  {
    art: "emergency-stop",
    wash: "bg-[radial-gradient(circle_at_50%_60%,var(--color-gain-line),var(--color-gain-wash)_70%)]",
    title: "Pause or withdraw anytime",
    text: "One tap stops every agent. Your cash is USDC you can send anywhere.",
    proof: <StatusPill tone="positive" icon="pause">Every agent is paused</StatusPill>
  }
]

/** Why it's safe: each guarantee something the app or the chain does today, with how it looks in the app. */
export function Safety() {
  return (
    <section aria-label="Safety" className="bg-[linear-gradient(180deg,var(--color-g-50),#fff)] px-4 py-20 sm:px-6">
      <div className="mx-auto grid max-w-[1200px] gap-12">
        <SectionIntro kicker="Safety" title="Your account answers only to you" />
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {GUARANTEES.map((guarantee) => (
            <li key={guarantee.title} className="grid">
              <div className="flex flex-col overflow-hidden rounded-2xl bg-white shadow-e2">
                <div className={cn("grid h-[132px] place-items-center", guarantee.wash)}>
                  <Illustration name={guarantee.art} size={80} aria-hidden />
                </div>
                <div className="flex flex-1 flex-col gap-4 p-5">
                  <div className="grid gap-1">
                    <h3 className="text-title-3 font-semibold">{guarantee.title}</h3>
                    <p className="text-body-sm text-g-600">{guarantee.text}</p>
                  </div>
                  <div className="mt-auto grid h-[120px] place-items-center overflow-hidden rounded-xl bg-g-50 px-4 shadow-[inset_0_0_0_1px_rgba(10,11,13,.04)]">
                    <div className="grid w-full justify-items-center">{guarantee.proof}</div>
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
