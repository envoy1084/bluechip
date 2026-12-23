import { LogoMark } from "@bluechip/ui/bluechip/logo"
import { BaseLogo } from "@bluechip/ui/logos/base"
import { companyLogos } from "@bluechip/ui/logos/company"
import { UsdcLogo } from "@bluechip/ui/logos/usdc"
import { type ComponentType, useId, useRef } from "react"
import { Asset } from "../../../kit/Asset.tsx"
import { ExportActions } from "../../../kit/export/ExportActions.tsx"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { AppIconTile } from "../../social/appIcons.tsx"

// The icons the web app installs with, as `node scripts/bin.ts og` renders them from the Social images page.
const APP_ICONS = [
  ["icon-512.png", "The manifest's icon", 512, false, 0.5],
  ["icon-maskable-512.png", "Android's maskable icon, shaped by the phone", 512, true, 0.46],
  ["icon-192.png", "The manifest's small icon", 192, false, 0.5],
  ["apple-touch-icon.png", "The home screen on iPhone", 180, true, 0.56]
] as const

export function AppIconSection() {
  return (
    <KitSection
      name="App icon"
      purpose="The chip in white on a blue tile."
      source="pages/social/appIcons.tsx"
      usedIn={["apps/web/public (manifest, apple-touch-icon, favicon)"]}
    >
      <InContext frame="phone" className="grid grid-cols-4 gap-4 bg-[linear-gradient(180deg,#dfe6ff,#f3f5ff)] p-6">
        {["bluechip", "Notes", "Camera", "Maps"].map((name, index) => (
          <span key={name} className="grid justify-items-center gap-1.5">
            {index === 0 ?
              (
                <span className="grid size-[60px] overflow-hidden rounded-[14px]">
                  <AppIconTile size={60} bleed mark={0.56} />
                </span>
              ) :
              <span className="size-[60px] rounded-[14px] bg-white/70 shadow-e1" />}
            <span className="text-caption-sm text-g-700">{name}</span>
          </span>
        ))}
      </InContext>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {APP_ICONS.map(([file, use, size, bleed, mark]) => (
          <Asset key={file} name={file.replace(".png", "")} label={`${use}, ${size} px`}>
            <AppIconSvg size={size} bleed={bleed} mark={mark} />
          </Asset>
        ))}
        <Asset name="favicon" label="The tab, 32 px">
          <LogoMark size={32} />
        </Asset>
      </div>
      <UsageNote
        when="Made by node scripts/bin.ts og."
        props={[
          [
            "bleed",
            "Fills the square for icons the platform shapes (iOS, maskable); otherwise a rounded tile on transparent."
          ],
          ["mark", "The chip's share of the side: 0.5 on a tile, more when the platform crops it."]
        ]}
      />
    </KitSection>
  )
}

export function PartnerLogosSection() {
  return (
    <KitSection
      name="Partner logos"
      purpose="USDC, Base and each company's mark."
      source="@bluechip/ui/logos/*"
      usedIn={["stocks", "assistant", "shared fields"]}
    >
      <InContext className="grid gap-5">
        <span className="flex flex-wrap items-center gap-6">
          <span className="flex items-center gap-2 text-body-sm font-[550]">
            <UsdcLogo size={22} />Cash (USDC)
          </span>
          <span className="flex items-center gap-2 text-body-sm font-[550]">
            <BaseLogo size={18} />On Base
          </span>
        </span>
      </InContext>
      <div className="grid gap-3 sm:grid-cols-2">
        <Asset name="usdc" label="USDC, 48">
          <UsdcLogo size={48} />
        </Asset>
        <Asset name="base" label="Base, 40">
          <BaseLogo size={40} />
        </Asset>
      </div>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(132px,1fr))] gap-3">
        {Object.entries(companyLogos).map(([symbol, CompanyLogo]) => (
          <CompanyTile key={symbol} symbol={symbol} logo={CompanyLogo} />
        ))}
      </ul>
      <UsageNote
        when="Only to say whose thing it is."
        props={[
          ["size", "Height in px; the width follows the mark."],
          ["label", "Its name for screen readers; without one it's decorative."]
        ]}
      />
    </KitSection>
  )
}

// A company's mark, small, with icon-only export buttons under it.
function CompanyTile({ symbol, logo: CompanyLogo }: { readonly symbol: string; readonly logo: ComponentType }) {
  const holder = useRef<HTMLSpanElement>(null)
  return (
    <li className="grid justify-items-center gap-2 rounded-lg bg-white px-3 pt-3 pb-1.5 shadow-e1">
      <span
        ref={holder}
        className="grid size-9 shrink-0 place-items-center rounded-[11px] bg-white shadow-e1 [&_svg]:h-auto [&_svg]:max-h-5 [&_svg]:max-w-6"
      >
        <CompanyLogo />
      </span>
      <span className="flex w-full items-center justify-between gap-1">
        <code className="pl-1 font-mono text-[11px] text-g-500">{symbol}</code>
        <ExportActions compact name={`logo-${symbol.toLowerCase()}`} source="svg" target={holder} />
      </span>
    </li>
  )
}

/**
 * An app icon as one SVG, for copying and downloading at its real size: the Social images page's tile (a radial blue
 * gradient lit from the top left, rounded unless it bleeds, without its lit top edge) with the white chip. The committed PNGs come from og.
 */
function AppIconSvg(
  { size, bleed, mark }: { readonly size: number; readonly bleed: boolean; readonly mark: number }
) {
  const id = useId()
  const tile = bleed ? size : size * 0.86
  const inset = (size - tile) / 2
  const chip = Math.round(size * mark)
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="size-24 text-white"
      role="img"
      aria-label="bluechip"
    >
      <defs>
        <radialGradient id={id} cx="30%" cy="15%" r="120%">
          <stop offset="0" stopColor="#4c76ff" />
          <stop offset="0.48" stopColor="#2a5bff" />
          <stop offset="1" stopColor="#1a3bc2" />
        </radialGradient>
      </defs>
      <rect x={inset} y={inset} width={tile} height={tile} rx={bleed ? 0 : size * 0.2} fill={`url(#${id})`} />
      <svg x={(size - chip) / 2} y={(size - chip) / 2} width={chip} height={chip} viewBox={`0 0 ${chip} ${chip}`}>
        <LogoMark size={chip} className="text-white" />
      </svg>
    </svg>
  )
}
