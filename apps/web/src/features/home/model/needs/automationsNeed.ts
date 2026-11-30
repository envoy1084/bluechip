// Automations that need a look: the one by name and why, or how many.
import { names, type Need, type NeedsFacts } from "./need.ts"

/** The automations that need a look, one line. */
export const automationsNeed = (automations: NeedsFacts["automations"]): ReadonlyArray<Need> => {
  const needLook = automations.filter((each) => each.attention !== null)
  const [first] = needLook
  if (first === undefined) return []

  return [
    needLook.length === 1 ?
      {
        key: "automations",
        tone: "warn",
        title: `${first.automation.name} needs attention`,
        detail: first.attention!,
        action: { _tag: "automation", automationId: first.automation.id },
        actionLabel: "Review"
      } :
      {
        key: "automations",
        tone: "warn",
        title: `${needLook.length} automations need attention`,
        detail: `${names(needLook.map((each) => each.automation.name))}.`,
        action: { _tag: "automations" },
        actionLabel: "Review"
      }
  ]
}
