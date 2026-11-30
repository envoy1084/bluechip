import { Empty, EmptyDescription, EmptyTitle } from "@bluechip/ui/components/empty"
import { InputGroup, InputGroupInput } from "@bluechip/ui/components/input-group"
import { Icon, type IconName } from "@bluechip/ui/icons/icon"
import { useState } from "react"
import { Asset } from "../../kit/AssetActions.tsx"
import { InContext, KitPage, KitSection, UsageNote } from "../../kit/Page.tsx"
import { StateSwitch } from "../../kit/StateSwitch.tsx"
import { ICON_GROUPS, ICONS } from "./icons/catalog.ts"

const NAMES = Object.keys(ICONS) as ReadonlyArray<IconName>

function IconFinder() {
  const [query, setQuery] = useState("")
  const [picked, setPicked] = useState<IconName>("face-id")
  const needle = query.trim().toLowerCase()
  const found = NAMES.filter((name) =>
    needle === "" || name.includes(needle) || ICONS[name].toLowerCase().includes(needle)
  )

  return (
    <div className="grid gap-4">
      <Asset name={`icon-${picked}`} label={`${picked}, 24 px`} className="max-w-[320px]">
        <Icon name={picked} size={24} className="size-12" />
      </Asset>
      <InputGroup className="max-w-[320px] bg-white">
        <Icon name="search" size={16} />
        <InputGroupInput
          type="search"
          aria-label="Find an icon"
          placeholder={`Find one of ${NAMES.length} icons`}
          value={query}
          onValueChange={setQuery}
          autoComplete="off"
        />
      </InputGroup>
      {found.length === 0 ?
        (
          <Empty variant="outline" size="sm">
            <EmptyTitle>No icon matches “{query.trim()}”</EmptyTitle>
            <EmptyDescription>Try a word like lock, cash or arrow.</EmptyDescription>
          </Empty>
        ) :
        ICON_GROUPS.map((group) => {
          const names = found.filter((name) => ICONS[name] === group)
          if (names.length === 0) return null
          return (
            <div key={group} className="grid gap-2">
              <h3 className="text-caption font-semibold tracking-[.06em] text-g-500 uppercase">{group}</h3>
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-2">
                {names.map((name) => (
                  <li key={name}>
                    <button
                      type="button"
                      aria-pressed={name === picked}
                      onClick={() => setPicked(name)}
                      className="grid w-full cursor-pointer justify-items-center gap-2 rounded-md bg-white px-2 pt-4 pb-2.5 text-ink shadow-e1 transition-shadow duration-fast ease-brand hover:shadow-e3 aria-pressed:shadow-[0_0_0_1.5px_var(--color-blue),var(--shadow-e1)]"
                    >
                      <Icon name={name} />
                      <code className="max-w-full truncate font-mono text-[11px] text-g-500">{name}</code>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
    </div>
  )
}

export function IconsPage() {
  return (
    <KitPage
      title="Icons"
      intro="Hugeicons under bluechip's names."
    >
      <KitSection
        name="Icon"
        purpose="One glyph by name."
        source="@bluechip/ui/icons/icon"
        usedIn={["every feature"]}
      >
        <StateSwitch
          label="Size"
          states={[14, 16, 20, 24].map((size) => ({
            label: `${size} px`,
            render: () => (
              <InContext className="flex flex-wrap items-center gap-5 text-ink">
                {(["face-id", "shield", "cash", "agents", "clock", "check-circle"] as const).map((name) => (
                  <Icon key={name} name={name} size={size} />
                ))}
              </InContext>
            )
          }))}
        />
        <IconFinder />
        <UsageNote
          when="Beside words; alone it needs a label."
          props={[
            ["name", "One of the names below; the type checks it."],
            ["size", "14 in captions, 16 in dense rows and small buttons, 20 by default, 24 for emphasis."],
            ["label", "Makes it an image with a name; without one it's hidden from screen readers."]
          ]}
          copy={[
            "Face ID's icon on whatever asks for Face ID; the shield beside what a limit did; stop-sign for blocked."
          ]}
        />
      </KitSection>
    </KitPage>
  )
}
