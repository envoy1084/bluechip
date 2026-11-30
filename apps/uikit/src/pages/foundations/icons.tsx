import { Button } from "@bluechip/ui/components/button"
import { Empty, EmptyDescription, EmptyTitle } from "@bluechip/ui/components/empty"
import { InputGroup, InputGroupInput } from "@bluechip/ui/components/input-group"
import { CopyIcon } from "@bluechip/ui/icons/copy-icon"
import { Icon, type IconName } from "@bluechip/ui/icons/icon"
import { useState } from "react"
import { InContext, KitPage, KitSection, UsageNote } from "../../kit/Page.tsx"
import { StateSwitch } from "../../kit/StateSwitch.tsx"
import { ICON_GROUPS, ICONS } from "./icons/catalog.ts"

const NAMES = Object.keys(ICONS) as ReadonlyArray<IconName>

function IconFinder() {
  const [query, setQuery] = useState("")
  const needle = query.trim().toLowerCase()
  const found = NAMES.filter((name) =>
    needle === "" || name.includes(needle) || ICONS[name].toLowerCase().includes(needle)
  )

  return (
    <div className="grid gap-4">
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
                  <li
                    key={name}
                    className="grid justify-items-center gap-2 rounded-md bg-white px-2 pt-4 pb-2.5 text-ink shadow-e1"
                  >
                    <Icon name={name} />
                    <code className="max-w-full truncate font-mono text-[11px] text-g-500">{name}</code>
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
  const [copied, setCopied] = useState(false)

  return (
    <KitPage
      title="Icons"
      intro="Hugeicons' free set, stroke rounded, under bluechip's own names. The colour follows the text; the size is 16 in dense rows, 20 by default, 24 for emphasis."
    >
      <KitSection
        name="Icon"
        purpose="One glyph by name. Decorative unless it carries a label, so the words beside it do the talking."
        source="@bluechip/ui/icons/icon"
        usedIn={["every feature"]}
      >
        <InContext frame="sheet" className="grid gap-3">
          <p className="inline-flex items-center gap-1.5 text-label-sm text-g-600">
            <Icon name="shield" size={14} />Nothing was bought. Your cash is where it was.
          </p>
          <span className="flex items-start gap-1.5 text-label-sm font-[550] text-blue">
            <Icon name="face-id" size={14} className="mt-px" />Over its $100 limit, so it needs your approval.
          </span>
          <span className="flex items-start gap-1.5 text-label-sm font-[550] text-warn">
            <Icon name="clock" size={14} className="mt-px" />Waiting: prices are paused. It tries again at 14:30.
          </span>
          <Button variant="secondary" size="sm" className="justify-self-start" onClick={() => setCopied(true)}>
            <CopyIcon copied={copied} />Copy address
          </Button>
        </InContext>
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
          when="Beside words that say the same thing, to help a scan: in buttons, decision lines, menu items. An icon alone is a button with an aria-label and a tooltip."
          props={[
            ["name", "One of the names below; the type checks it."],
            ["size", "14 in captions, 16 in dense rows and small buttons, 20 by default, 24 for emphasis."],
            ["label", "Makes it an image with a name; without one it's hidden from screen readers."],
            ["CopyIcon copied", "Copy that turns into a check once copied."]
          ]}
          copy={[
            "Face ID's icon on whatever asks for Face ID; the shield beside what a limit did; stop-sign for blocked."
          ]}
        />
      </KitSection>
    </KitPage>
  )
}
