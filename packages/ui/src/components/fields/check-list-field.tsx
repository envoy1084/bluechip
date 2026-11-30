import { type ReactNode, useId } from "react"
import { cn } from "../../lib/cn.ts"
import { Checkbox } from "../checkbox.tsx"
import { FieldHelp } from "./field-help.tsx"

/** One choice of a {@link CheckListField}: its name, a line on what it is, and what picking it also does. */
export interface CheckListOption<A extends string> {
  readonly value: A
  readonly label: string
  /** Its mark, beside its name: a venue's logo. */
  readonly icon?: ReactNode
  readonly description?: string | undefined
  /** What picking it also does, or why it can't change: "Adds a fair price too." */
  readonly note?: string | undefined
  readonly disabled?: boolean | undefined
}

/** Several of a few choices, each with a line on what it is: where an agent may trade. */
export function CheckListField<A extends string>(
  { label, labelHidden = false, help, value, options, problem, onChange }: Readonly<{
    label: string
    /** Named for screen readers only, where the heading above already says it (a rule's own title). */
    labelHidden?: boolean
    help?: string | undefined
    value: ReadonlyArray<A>
    options: ReadonlyArray<CheckListOption<A>>
    problem?: string | undefined
    onChange: (option: A, checked: boolean) => void
  }>
) {
  const id = useId()

  return (
    <fieldset className="grid min-w-0 gap-1.5" aria-describedby={problem === undefined ? undefined : `${id}-problem`}>
      <legend className="mb-1.5 inline-flex items-center gap-1.5">
        <span className={cn("text-[13.5px] font-medium text-g-700", labelHidden && "sr-only")}>{label}</span>
        <FieldHelp label={label} help={help} />
      </legend>
      <ul className="grid gap-1">
        {options.map((option) => {
          const optionId = `${id}-${option.value}`
          return (
            <li key={option.value}>
              <label
                htmlFor={optionId}
                className={cn(
                  "grid cursor-pointer items-center gap-x-2.5 rounded-md px-2 py-2 transition-colors duration-fast hover:bg-g-50",
                  option.icon === undefined ?
                    "grid-cols-[18px_minmax(0,1fr)]" :
                    "grid-cols-[18px_18px_minmax(0,1fr)]",
                  option.disabled === true && "cursor-not-allowed hover:bg-transparent"
                )}
              >
                <Checkbox
                  id={optionId}
                  checked={value.includes(option.value)}
                  disabled={option.disabled ?? false}
                  onCheckedChange={(checked) => onChange(option.value, checked)}
                />
                {option.icon === undefined ? null : (
                  <span
                    aria-hidden
                    className="grid size-[18px] place-items-center [&_svg]:max-h-full [&_svg]:max-w-full"
                  >
                    {option.icon}
                  </span>
                )}
                <span className="grid gap-0.5">
                  <span className="text-[13.5px] font-medium text-g-800">{option.label}</span>
                  {option.description === undefined ?
                    null :
                    <span className="text-label-sm text-g-500">{option.description}</span>}
                  {option.note === undefined ?
                    null :
                    <span className="text-label-sm font-medium text-g-700">{option.note}</span>}
                </span>
              </label>
            </li>
          )
        })}
      </ul>
      {problem === undefined ?
        null :
        <p id={`${id}-problem`} className="text-label-sm font-medium text-loss">{problem}</p>}
    </fieldset>
  )
}
