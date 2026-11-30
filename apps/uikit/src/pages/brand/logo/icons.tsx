import { LogoMark } from "@bluechip/ui/bluechip/logo"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { BaseLogo } from "@bluechip/ui/logos/base"
import { companyLogos } from "@bluechip/ui/logos/company"
import { UsdcLogo } from "@bluechip/ui/logos/usdc"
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
      purpose="The rising chip in white on a blue tile, lit from the top left, for the home screen and the browser. The favicon is the blue chip alone."
      source="apps/uikit/src/pages/social/appIcons.tsx"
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
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {APP_ICONS.map(([file, use, size, bleed, mark]) => (
          <li key={file} className="grid gap-2 rounded-lg bg-white p-3 shadow-e1">
            <span className="grid aspect-square place-items-center rounded-md bg-[conic-gradient(#f4f5f7_25%,#fff_0_50%,#f4f5f7_0_75%,#fff_0)] bg-size-[16px_16px]">
              <span className="grid size-24 place-items-center">
                <AppIconTile size={96} bleed={bleed} mark={mark} />
              </span>
            </span>
            <code className="truncate font-mono text-[11px] text-g-600">{file}</code>
            <span className="text-caption text-g-500">{use}, {size} px</span>
          </li>
        ))}
        <li className="grid gap-2 rounded-lg bg-white p-3 shadow-e1">
          <span className="flex aspect-square items-end justify-center gap-3 rounded-md bg-[conic-gradient(#f4f5f7_25%,#fff_0_50%,#f4f5f7_0_75%,#fff_0)] bg-size-[16px_16px] pb-5">
            {[48, 32, 16].map((size) => <LogoMark key={size} size={size} />)}
          </span>
          <code className="truncate font-mono text-[11px] text-g-600">favicon.ico</code>
          <span className="text-caption text-g-500">The tab, at 16, 32 and 48 px</span>
        </li>
      </ul>
      <UsageNote
        when="The files are made, not drawn: change the tile in the Social images page's appIcons.tsx, then run node scripts/bin.ts og and commit the PNGs."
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
      name="Partner and company logos"
      purpose="Others' marks, vendored as they publish them: USDC on cash, Base where something runs, each company on its stock's page."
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
          <TickerChip symbol="USDC" />
        </span>
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(120px,1fr))] gap-3">
          {Object.entries(companyLogos).map(([symbol, CompanyLogo]) => (
            <li key={symbol} className="grid justify-items-center gap-2 rounded-lg bg-white p-3 shadow-e1">
              <span className="grid size-9 shrink-0 place-items-center rounded-[11px] bg-white shadow-e1 [&_svg]:h-auto [&_svg]:max-h-5 [&_svg]:max-w-6">
                <CompanyLogo />
              </span>
              <TickerChip symbol={symbol} size="sm" />
            </li>
          ))}
        </ul>
      </InContext>
      <UsageNote
        when="Only to say whose thing it is: a stock page's title, cash. They never stand in for a ticker chip, and never sit beside our logo as a partnership."
        props={[
          ["size", "Height in px; the width follows the mark."],
          ["label", "Its name for screen readers; without one it's decorative."]
        ]}
      />
    </KitSection>
  )
}
