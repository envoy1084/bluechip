// The web app's one filter bar (`FilterTabs` in `apps/web/src/components/`): segmented tabs with counts.
import { Tabs, TabsCount, TabsList, TabsTab } from "@bluechip/ui/components/tabs"
import { Icon, type IconName } from "@bluechip/ui/icons/icon"

export interface FilterOption {
  readonly value: string
  readonly label: string
  readonly icon?: IconName
  readonly count?: number
}

/** Segmented tabs, each with its count (hidden at zero), scrolling sideways on a phone. */
export function FilterTabs({ label, value, options, onChange }: {
  readonly label: string
  readonly value: string
  readonly options: ReadonlyArray<FilterOption>
  readonly onChange: (value: string) => void
}) {
  return (
    <Tabs variant="segmented" value={value} onValueChange={(next) => onChange(String(next))} className="w-auto">
      <TabsList
        aria-label={label}
        className="max-w-full max-sm:pr-6 max-sm:[mask-image:linear-gradient(to_right,#000_calc(100%-24px),transparent)] [&_[role=tab]]:h-[30px] [&_[role=tab]]:gap-1.5 [&_[role=tab]]:px-3 [&_[role=tab]]:text-label-sm"
      >
        {options.map((option) => (
          <TabsTab key={option.value} value={option.value}>
            {option.icon === undefined ? null : <Icon name={option.icon} size={14} />}
            {option.label}
            {option.count === undefined || option.count === 0 ? null : <TabsCount>{option.count}</TabsCount>}
          </TabsTab>
        ))}
      </TabsList>
    </Tabs>
  )
}
