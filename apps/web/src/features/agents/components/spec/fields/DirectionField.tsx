import { Direction } from "@bluechip/domain/policies/Trade"
import { ChoiceField } from "@bluechip/ui/components/fields/choice-field"
import { DIRECTION_LABELS } from "../../../model/fieldText.ts"

const HELP: Readonly<Record<Direction, string>> = {
  both: "It may buy and sell the stocks you pick. It comes with a weekly loss limit.",
  buy: "It only ever buys. It can never sell what you hold.",
  sell: "It only ever sells, so it never spends your cash. It comes with a weekly loss limit."
}

/** Which way it trades; one that sells comes with a weekly loss limit. */
export function DirectionField(
  { label, value, problem, onChange }: Readonly<{
    label: string
    value: Direction
    problem?: string | undefined
    onChange: (direction: Direction) => void
  }>
) {
  return (
    <ChoiceField
      label={label}
      help={HELP[value]}
      value={value}
      options={Direction.literals.map((direction) => ({ value: direction, label: DIRECTION_LABELS[direction] }))}
      problem={problem}
      onChange={onChange}
    />
  )
}
