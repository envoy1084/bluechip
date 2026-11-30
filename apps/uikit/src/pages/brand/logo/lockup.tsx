import { Logo, LogoMark } from "@bluechip/ui/bluechip/logo"
import { Badge } from "@bluechip/ui/components/badge"
import { Button } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { cn } from "@bluechip/ui/lib/cn"
import type { ReactNode } from "react"
import { Asset } from "../../../kit/AssetActions.tsx"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"

export function LogoSection() {
  return (
    <KitSection
      name="Logo"
      purpose="The rising chip and the wordmark."
      source="@bluechip/ui/bluechip/logo"
      usedIn={["shell", "landing", "help", "onboarding", "assistant", "audit"]}
    >
      <StateSwitch
        label="Where"
        states={[
          {
            label: "The app's sidebar",
            render: () => (
              <InContext className="grid max-w-[260px] gap-3">
                <span className="flex items-center">
                  <Logo />
                  <Badge variant="warning" className="ml-2 self-start">Paper</Badge>
                </span>
                {(["home", "chat", "portfolio"] as const).map((icon) => (
                  <span
                    key={icon}
                    className="flex items-center gap-2.5 px-1 text-body-sm font-medium text-g-600 capitalize"
                  >
                    <Icon name={icon} size={18} />
                    {icon}
                  </span>
                ))}
              </InContext>
            )
          },
          {
            label: "The landing's bar",
            render: () => (
              <InContext frame="page" className="flex h-16 items-center justify-between px-5">
                <Logo size={24} />
                <span className="flex items-center gap-1.5">
                  <Button variant="ghost" size="sm">Sign in</Button>
                  <Button size="sm">Get started</Button>
                </span>
              </InContext>
            )
          },
          {
            label: "A phone's header",
            render: () => (
              <InContext frame="phone" className="flex items-center gap-2.5">
                <LogoMark />
                <b className="text-title-3 font-semibold">Chat</b>
              </InContext>
            )
          }
        ]}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <Asset name="bluechip-logo" label="Lockup">
          <LockupSvg size={40} />
        </Asset>
        <Asset name="bluechip-logo-small" label="Lockup, 22">
          <LockupSvg size={22} />
        </Asset>
      </div>
      <UsageNote
        when="Once per frame; the mark alone on phones."
        props={[
          ["size", "The mark's height in px; the wordmark is 0.82 of it, weight 650, tracking −4.5%."],
          ["className", "Spacing only. Its colours are fixed: blue mark, ink wordmark."]
        ]}
        copy={["bluechip is always lowercase, also at the start of a sentence, and never split, spaced or styled."]}
      />
    </KitSection>
  )
}

export function LogoMarkSection() {
  return (
    <KitSection
      name="Logo mark"
      purpose="The rising chip alone."
      source="@bluechip/ui/bluechip/logo"
      usedIn={["assistant", "audit", "landing", "shared AppPage"]}
    >
      <InContext className="flex flex-wrap items-center gap-x-10 gap-y-6">
        <span className="flex items-center gap-2 text-label-sm text-g-600">
          <LogoMark size={12} />bluechip, for you
        </span>
        <span className="flex items-center gap-2.5 rounded-[16px] bg-white px-3 py-2.5 text-body-sm shadow-e1">
          <LogoMark size={15} />I bought $50.00 of Apple, as you asked.
        </span>
      </InContext>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Asset name="bluechip-mark" label="Mark, blue">
          <LogoMark size={48} />
        </Asset>
        <Asset name="bluechip-mark-ink" label="Mark, ink">
          <LogoMark size={48} className="text-ink" />
        </Asset>
        <Asset name="bluechip-mark-white" label="Mark, white">
          <span className="grid size-16 place-items-center rounded-[14px] bg-blue">
            <LogoMark size={36} className="text-white" />
          </span>
        </Asset>
        <Asset name="bluechip-mark-16" label="Mark, 16">
          <LogoMark size={16} />
        </Asset>
      </div>
      <UsageNote
        when="Where the name is already said."
        props={[["size", "Width and height in px."], ["className", "text-white on blue; nothing else."]]}
      />
    </KitSection>
  )
}

function Ground(
  { label, className, children }: { readonly label: string; readonly className: string; readonly children: ReactNode }
) {
  return (
    <figure className="grid gap-2">
      <span className={cn("grid h-28 place-items-center rounded-lg", className)}>{children}</span>
      <figcaption className="text-caption text-g-500">{label}</figcaption>
    </figure>
  )
}

export function ClearSpaceSection() {
  return (
    <KitSection
      name="Clear space"
      purpose="A mark's height of room, on light grounds."
      source="@bluechip/ui/bluechip/logo"
      usedIn={[]}
    >
      <InContext className="grid place-items-center">
        <span className="relative p-[22px] outline-1 outline-dashed outline-blue/40">
          <Logo size={44} />
          <span aria-hidden className="absolute top-0 left-0 size-[22px] bg-blue-50" />
          <span aria-hidden className="absolute right-0 bottom-0 size-[22px] bg-blue-50" />
        </span>
        <span className="mt-3 text-caption text-g-500">
          The tinted squares are half the mark; leave the whole mark's height clear
        </span>
      </InContext>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Ground label="White, cards" className="bg-white shadow-e1">
          <Logo />
        </Ground>
        <Ground label="Canvas, the page" className="bg-canvas shadow-e1">
          <Logo />
        </Ground>
        <Ground label="The sidebar, g-50" className="bg-g-50 shadow-e1">
          <Logo />
        </Ground>
        <Ground label="Base Blue, white mark" className="bg-blue">
          <LogoMark size={32} className="text-white" />
        </Ground>
      </div>
      <UsageNote when="No dark theme; white on Base Blue only." />
    </KitSection>
  )
}

const DONTS: ReadonlyArray<readonly [what: string, art: ReactNode]> = [
  ["Recolour the wordmark", <Logo key="c" className="text-blue [&>span:last-child]:text-loss" />],
  ["Stretch or squash it", <Logo key="s" className="scale-x-150" />],
  [
    "Capitalise it",
    <span key="u" className="inline-flex items-center gap-2">
      <LogoMark />
      <b className="text-[18px] font-[650] tracking-[-0.045em]">Bluechip</b>
    </span>
  ],
  [
    "Put it on a busy or dark ground",
    <span key="d" className="rounded-md bg-[linear-gradient(110deg,var(--color-ink),var(--color-lilac))] p-3">
      <Logo />
    </span>
  ]
]

export function DoDontSection() {
  return (
    <KitSection
      name="Do and don't"
      purpose="Use the lockup as it is."
      source="@bluechip/ui/bluechip/logo"
      usedIn={[]}
    >
      <div className="grid gap-3 md:grid-cols-2">
        <figure className="grid gap-2">
          <span className="grid h-32 place-items-center rounded-lg bg-white shadow-e1">
            <Logo size={28} />
          </span>
          <figcaption className="flex items-center gap-1.5 text-label font-[550] text-gain">
            <Icon name="check-circle" size={16} />Do: the component, at a size from the scale, on a light ground
          </figcaption>
        </figure>
        <div className="grid grid-cols-2 gap-3">
          {DONTS.map(([what, art]) => (
            <figure key={what} className="grid gap-2">
              <span
                aria-hidden
                className="grid h-[58px] place-items-center overflow-hidden rounded-lg bg-white shadow-e1"
              >
                {art}
              </span>
              <figcaption className="flex items-center gap-1.5 text-label-sm font-[550] text-loss">
                <Icon name="close" size={14} />Don't {what.charAt(0).toLowerCase() + what.slice(1)}
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
      <UsageNote
        when="Never redraw it."
        copy={[
          "Never pair it with Base's or Coinbase's marks as if they were ours; theirs appear only to say where something runs."
        ]}
      />
    </KitSection>
  )
}

/**
 * The lockup as one SVG, for copying and downloading: the mark beside the wordmark set in Inter at the component's
 * proportions (0.82 of the mark, weight 650, tracking −4.5%). The app draws it with `Logo`; this exists to export it.
 */
function LockupSvg({ size }: { readonly size: number }) {
  const font = size * 0.82
  const width = Math.round(size + size * 0.36 + font * 4.35)
  return (
    <svg
      width={width}
      height={size}
      viewBox={`0 0 ${width} ${size}`}
      role="img"
      aria-label="bluechip"
      className="text-blue"
    >
      <LogoMark size={size} />
      <text
        x={size + size * 0.36}
        y={size * 0.78}
        fill="#0a0b0d"
        fontFamily="Inter Variable, Inter, sans-serif"
        fontSize={font}
        fontWeight={650}
        letterSpacing={`${-0.045 * font}px`}
      >
        bluechip
      </text>
    </svg>
  )
}
