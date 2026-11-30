import { Button } from "@bluechip/ui/components/button"
import { Empty, EmptyContent, EmptyDescription, EmptyTitle } from "@bluechip/ui/components/empty"
import { Illustration, ILLUSTRATION_NAMES, ILLUSTRATIONS } from "@bluechip/ui/illustrations/illustration"
import { InContext, KitPage, KitSection, UsageNote } from "../../kit/Page.tsx"
import { StateSwitch } from "../../kit/StateSwitch.tsx"
import { USED_IN } from "./illustrations/usage.ts"

const SIZES = [24, 48, 96, 160, 240] as const

export function IllustrationsPage() {
  return (
    <KitPage
      title="Illustrations"
      intro="Small objects for the moments that need more than an icon: an empty list, a settings section, a step of the landing. Each is one drawing that renders as crisp pixel art in the interface and as line halftone when it's large."
    >
      <KitSection
        name="Illustration"
        purpose="One object by name, as pixel art (24 to 96 px) or line halftone (160 px and up), drawn from the same shapes so the two never drift apart."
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
          when="Empty states (through the web app's IllustratedEmpty, halftone at 110 to 160 px), settings sections' headers and the landing's points. Pixel when small, halftone when large; never both in one composition."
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
        purpose={`All ${ILLUSTRATION_NAMES.length} objects: pixel at 96 px, halftone at 160 px, the name to pass, and where the web app shows it.`}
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
                  <span className="grid size-24 place-items-center rounded-lg bg-white shadow-e1">
                    <Illustration name={name} size={96} />
                  </span>
                  <span className="grid min-w-0 place-items-center">
                    <Illustration
                      name={name}
                      variant="halftone"
                      size={160}
                      animate={false}
                      label={`${object.label}, halftone`}
                    />
                  </span>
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
    </KitPage>
  )
}
