import { Button } from "@bluechip/ui/components/button"
import { Empty, EmptyContent, EmptyDescription, EmptyTitle } from "@bluechip/ui/components/empty"
import { Illustration, ILLUSTRATION_NAMES, ILLUSTRATIONS } from "@bluechip/ui/illustrations/illustration"
import { InContext, KitPage, KitSection, UsageNote } from "../../kit/Page.tsx"
import { StateSwitch } from "../../kit/StateSwitch.tsx"
import { CanvasPng } from "./illustrations/canvas-png.tsx"
import { USED_IN } from "./illustrations/usage.ts"

const SIZES = [24, 48, 96, 160, 240] as const

// The code that draws every illustration and scene, kept so new ones can be made.
const SOURCES: ReadonlyArray<readonly [file: string, what: string]> = [
  ["illustrations/shapes.ts", "The shape vocabulary and materials, on a 20 by 20 grid."],
  ["illustrations/objects.ts", "Every object as one drawing, with its palette."],
  ["illustrations/ledger-objects.ts", "The money and automation objects."],
  ["illustrations/pixel.ts", "Renders a drawing as lit pixel art."],
  ["illustrations/halftone.ts", "Renders the same drawing as line halftone."],
  ["motion/halftone/engine.ts, draw.ts", "The halftone engine: cells, inks, the pointer, still frames."],
  ["motion/halftone/scenes/", "The animated scenes: warp, logo, clouds, butterflies and more."]
]

export function IllustrationsPage() {
  return (
    <KitPage
      title="Illustrations"
      intro="Small objects, in pixel art or halftone."
    >
      <KitSection
        name="Illustration"
        purpose="One object, pixel or halftone."
        source="@bluechip/ui/illustrations/illustration"
        usedIn={[
          "activity",
          "agents",
          "assistant",
          "automations",
          "home",
          "landing",
          "notifications",
          "security",
          "settings"
        ]}
      >
        <InContext frame="phone">
          <Empty size="md">
            <Illustration name="butterfly" variant="halftone" size={160} animate className="-my-2" />
            <EmptyTitle>No agents yet</EmptyTitle>
            <EmptyDescription>
              Start one from a template. You set its limits, and it trades only once they're locked.
            </EmptyDescription>
            <EmptyContent className="flex flex-wrap justify-center gap-2">
              <Button>New agent</Button>
              <Button variant="secondary">Ask the assistant</Button>
            </EmptyContent>
          </Empty>
        </InContext>
        <StateSwitch
          label="Size"
          states={SIZES.map((size) => ({
            label: `${size} px`,
            render: () => (
              <InContext className="flex flex-wrap items-end justify-center gap-8">
                <Illustration name="passkey" size={size} variant={size >= 160 ? "halftone" : "pixel"} animate={false} />
                <Illustration name="shield" size={size} variant={size >= 160 ? "halftone" : "pixel"} animate={false} />
                <Illustration
                  name="seedling"
                  size={size}
                  variant={size >= 160 ? "halftone" : "pixel"}
                  animate={false}
                />
              </InContext>
            )
          }))}
        />
        <UsageNote
          when="Pixel when small, halftone when large."
          props={[
            ["name", "One of the objects below."],
            ["variant", "pixel (default) or halftone."],
            ["size", "24, 48, 96, 160 or 240; pick the size for the slot, not the space left."],
            ["animate", "Lets a halftone drift and follow the pointer; still under reduced motion."],
            ["label", "Its name for screen readers; pass aria-hidden when the words beside it say it."]
          ]}
        />
      </KitSection>

      <KitSection
        name="Illustration set"
        purpose="Every object, and where it shows."
        source="@bluechip/ui/illustrations/illustration"
        usedIn={["see each object"]}
      >
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-4">
          {ILLUSTRATION_NAMES.map((name) => {
            const object = ILLUSTRATIONS[name]
            const used = USED_IN[name]
            return (
              <article key={name} className="grid grid-rows-[auto_1fr] overflow-hidden rounded-lg bg-white shadow-e2">
                <div className="grid grid-cols-[96px_minmax(0,1fr)] items-center gap-2 border-b border-g-100 bg-g-50 py-3 pr-3 pl-4">
                  <CanvasPng name={`${name}-pixel-96`}>
                    <span className="grid size-24 place-items-center rounded-lg bg-white shadow-e1">
                      <Illustration name={name} size={96} />
                    </span>
                  </CanvasPng>
                  <CanvasPng name={`${name}-halftone-160`}>
                    <Illustration
                      name={name}
                      variant="halftone"
                      size={160}
                      animate={false}
                      label={`${object.label}, halftone`}
                    />
                  </CanvasPng>
                </div>
                <div className="grid content-start gap-1.5 px-4 pt-3.5 pb-4">
                  <div className="flex items-center justify-between gap-2.5">
                    <h3 className="text-body font-semibold tracking-[-0.015em]">{object.label}</h3>
                    <code className="rounded-xs bg-g-100 px-1.5 py-0.5 font-mono text-[11.5px] text-g-600">{name}</code>
                  </div>
                  <p className="text-label text-g-600">{object.usedFor}</p>
                  <p className="text-caption text-g-500">
                    {used === undefined ? "Not used in the web app yet." : `In ${used.join(", ")}.`}
                  </p>
                </div>
              </article>
            )
          })}
        </div>
      </KitSection>

      <KitSection
        name="Making new ones"
        purpose="Draw one object; both styles come from it."
        source="packages/ui/src/illustrations"
      >
        <ol className="grid gap-2 rounded-lg bg-white p-5 text-body-sm shadow-e1">
          {SOURCES.map(([file, what]) => (
            <li key={file} className="grid gap-0.5 sm:grid-cols-[260px_minmax(0,1fr)] sm:gap-6">
              <code className="font-mono text-[12px] text-ink">{file}</code>
              <span className="text-g-600">{what}</span>
            </li>
          ))}
        </ol>
        <UsageNote
          when="Add an object"
          props={[
            ["draw(t)", "Shapes on the 20 by 20 grid: rect, disc, ell, poly, line, ring, each with a material."],
            ["palette, tones", "Four halftone inks, lightest first, and darkness per material."],
            ["glint, scan, path", "Halftone extras: a gold glint along a path, a scan line."]
          ]}
        />
      </KitSection>
    </KitPage>
  )
}
