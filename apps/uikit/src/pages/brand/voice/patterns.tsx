import { Icon } from "@bluechip/ui/icons/icon"
import { KitSection } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { PATTERNS } from "./content.ts"

const LABELS: Readonly<Record<keyof typeof PATTERNS, string>> = {
  buttons: "Buttons",
  errors: "Errors",
  empty: "Empty states",
  toasts: "Toasts",
  confirmations: "Confirmations",
  numbers: "Numbers"
}

export function PatternsSection() {
  return (
    <KitSection name="Patterns" purpose="Six shapes most interface copy takes." source="brand voice">
      <StateSwitch
        label="Pattern"
        states={(Object.keys(PATTERNS) as ReadonlyArray<keyof typeof PATTERNS>).map((key) => {
          const { rule, yes, no } = PATTERNS[key]
          return {
            label: LABELS[key],
            render: () => (
              <div className="grid gap-4 rounded-lg bg-white p-5 shadow-e1">
                <p className="text-body text-ink">{rule}</p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <ul className="grid content-start gap-1.5">
                    {yes.map((line) => (
                      <li key={line} className="flex items-start gap-2 text-body-sm text-ink">
                        <Icon name="check" size={16} className="mt-0.5 text-gain" />
                        {line}
                      </li>
                    ))}
                  </ul>
                  <ul className="grid content-start gap-1.5">
                    {no.map((line) => (
                      <li key={line} className="flex items-start gap-2 text-body-sm text-g-500">
                        <Icon name="close" size={16} className="mt-0.5 text-loss" />
                        <s className="decoration-loss/40">{line}</s>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )
          }
        })}
      />
    </KitSection>
  )
}
