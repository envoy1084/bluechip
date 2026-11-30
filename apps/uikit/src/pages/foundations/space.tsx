import { Button } from "@bluechip/ui/components/button"
import { Input } from "@bluechip/ui/components/input"
import { cn } from "@bluechip/ui/lib/cn"
import type { ReactNode } from "react"
import { InContext, KitPage, KitSection, UsageNote } from "../../kit/Page.tsx"

// Tailwind's 4 px step, as the web app uses it: the gaps and paddings that recur across its screens.
const SPACING = [
  ["1", 4, "An icon and its label"],
  ["1.5", 6, "A label and its field"],
  ["2", 8, "Buttons side by side"],
  ["3", 12, "Rows of a list, a card's parts"],
  ["4", 16, "A card's padding on phones, page gutter"],
  ["5", 20, "A card's padding"],
  ["6", 24, "Between sections of a card"],
  ["8", 32, "Between a page's sections"],
  ["10", 40, "A page's top on desktop"]
] as const

const RADII = [
  ["xs", 6, "Chips, keys"],
  ["sm", 8, "Small buttons, menu items"],
  ["md", 10, "Buttons, fields"],
  ["lg", 14, "Cards, tables"],
  ["xl", 18, "Sheets, banners"],
  ["2xl", 24, "Dialogs, hero art"]
] as const

const ELEVATION = [
  ["hair", "shadow-hair", "An edge with no lift"],
  ["e1", "shadow-e1", "Flat cards, rows, tables"],
  ["e2", "shadow-e2", "Cards"],
  ["e3", "shadow-e3", "Menus, popovers, a card on hover"],
  ["e4", "shadow-e4", "Dialogs and sheets"]
] as const

const SURFACES = [
  ["surface-primary", "surface-primary", "Buy with Face ID", "The one action that matters"],
  ["surface-secondary", "surface-secondary", "Review withdrawal", "Everything else you press"],
  ["surface-danger", "surface-danger", "Pause all agents", "Quiet destructive actions"],
  ["surface-field", "surface-field text-g-400", "Search by name or stock", "Fields and chips at rest"],
  ["surface-well", "surface-well text-g-600", "$180 of $250", "Meters, grouped rows"],
  ["surface-glass", "surface-glass", "Prices are paused", "Bars and cards over art"]
] as const

function Token({ children }: { readonly children: ReactNode }) {
  return (
    <code className="w-fit rounded-[5px] bg-white px-1.5 py-px font-mono text-[11.5px] text-g-700 shadow-[inset_0_0_0_1px_var(--color-g-200)]">
      {children}
    </code>
  )
}

export function SpacePage() {
  return (
    <KitPage
      title="Space and depth"
      intro="A 4 px step for every gap, corners that grow with their surface, and soft layered shadows instead of borders."
    >
      <KitSection
        name="Spacing"
        purpose="Tailwind's 4 px scale, used in a few recurring steps so screens share a rhythm."
        source="tailwindcss (spacing 0.25rem)"
        usedIn={["every feature"]}
      >
        <ul className="grid gap-2 rounded-lg bg-white p-5 shadow-e1">
          {SPACING.map(([step, px, use]) => (
            <li key={step} className="grid grid-cols-[64px_120px_minmax(0,1fr)] items-center gap-4">
              <Token>{step}</Token>
              <span className="h-3 rounded-xs bg-blue-200" style={{ width: px * 2 }} />
              <span className="text-label text-g-600">
                <b className="font-semibold text-ink tabular-nums">{px} px</b> {use}
              </span>
            </li>
          ))}
        </ul>
        <UsageNote when="Gaps on the parent (gap-*), not margins on children. Blocks read in paragraphs: tighter inside a group, wider between groups." />
      </KitSection>

      <KitSection
        name="Radius"
        purpose="Rounder as surfaces grow; a corner inside another steps down one size."
        source="packages/ui/src/styles/theme.css"
        usedIn={["every feature"]}
      >
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(130px,1fr))] gap-3">
          {RADII.map(([token, px, use]) => (
            <li key={token} className="grid justify-items-start gap-2 rounded-lg bg-white p-4 shadow-e1">
              <span
                className="size-16 bg-blue-50 shadow-[inset_0_0_0_1.5px_var(--color-blue)]"
                style={{ borderRadius: `var(--radius-${token})` }}
              />
              <Token>rounded-{token}</Token>
              <span className="text-caption text-g-500">
                <span className="tabular-nums">{px} px</span>, {use}
              </span>
            </li>
          ))}
        </ul>
        <UsageNote when="The component's own radius stays; set one only on a surface you make." />
      </KitSection>

      <KitSection
        name="Elevation"
        purpose="Five shadows, each a hairline edge and a soft drop. Higher levels float over lower ones."
        source="packages/ui/src/styles/theme.css"
        usedIn={["every feature"]}
      >
        <InContext className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,150px),1fr))] gap-5 surface-well">
          {ELEVATION.map(([token, className, use]) => (
            <span key={token} className={cn("grid min-h-28 content-end gap-1 rounded-lg bg-white p-4", className)}>
              <Token>shadow-{token}</Token>
              <span className="text-caption text-g-500">{use}</span>
            </span>
          ))}
        </InContext>
        <UsageNote when="A card on the page is e2, rows and tables e1, anything that opens over the page e3 or e4. No borders for depth." />
      </KitSection>

      <KitSection
        name="Surfaces"
        purpose="The depth language as utilities: a gradient, a lit top edge and a soft drop, shared by buttons, fields and chips."
        source="packages/ui/src/styles/surfaces.css"
        usedIn={["@bluechip/ui components"]}
      >
        <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,200px),1fr))] gap-3">
          {SURFACES.map(([token, className, label, use]) => (
            <li key={token} className="grid gap-3 rounded-lg bg-white p-4 shadow-e1">
              {token === "surface-glass" ?
                (
                  <span className="relative h-[38px] overflow-hidden rounded-md bg-[linear-gradient(110deg,var(--color-blue),var(--color-cerulean)_45%,var(--color-lime))]">
                    <span
                      className={cn(
                        "absolute inset-x-2 inset-y-1.5 grid place-items-center rounded-sm text-label font-[550]",
                        className
                      )}
                    >
                      {label}
                    </span>
                  </span>
                ) :
                (
                  <span
                    className={cn(
                      "flex h-[38px] items-center justify-center rounded-md px-3 text-body-sm font-[550]",
                      className
                    )}
                  >
                    {label}
                  </span>
                )}
              <span className="grid gap-1">
                <Token>{token}</Token>
                <span className="text-caption text-g-500">{use}</span>
              </span>
            </li>
          ))}
        </ul>
        <UsageNote when="Components already wear these. Reach for one only when you build a surface the components don't cover." />
      </KitSection>

      <KitSection
        name="Focus ring"
        purpose="Every control shows where the keyboard is: an outline for buttons and toggles, a soft ring for fields."
        source="packages/ui/src/styles/surfaces.css"
        usedIn={["@bluechip/ui components"]}
      >
        <InContext className="flex flex-wrap items-center gap-x-10 gap-y-6">
          <span className="grid justify-items-start gap-2.5">
            <Button variant="secondary" tabIndex={-1} className="outline-2 outline-offset-2 outline-blue">
              Review withdrawal
            </Button>
            <Token>outline-2 outline-offset-2 outline-blue</Token>
          </span>
          <span className="grid w-60 justify-items-start gap-2.5">
            <Input
              aria-label="A focused field"
              defaultValue="Alex Rivera"
              tabIndex={-1}
              className="shadow-[0_0_0_1px_var(--color-blue),0_0_0_4px_rgba(42,91,255,.12)]"
            />
            <Token>fields: 1 px blue and a 4 px halo</Token>
          </span>
          <span className="grid justify-items-start gap-2.5">
            <span className="grid h-[38px] w-40 place-items-center rounded-md bg-white text-body-sm text-g-600 ring-focus">
              Your own control
            </span>
            <Token>ring-focus</Token>
          </span>
        </InContext>
        <UsageNote when="Only on :focus-visible. A control you make yourself uses ring-focus or the outline; never remove one." />
      </KitSection>
    </KitPage>
  )
}
