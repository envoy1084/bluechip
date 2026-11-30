// What keeps a draft from saving, by where it is: bluechip's problems and the domain schema's issues, each about one
// part (its index among the conditions) and one of its fields.
import { AutomationProblem } from "@bluechip/domain/automations/Automation"

export type Part = AutomationProblem["part"]

const PATH =
  /^(name|trigger|action|settings)(?:\.(?:config\.)?([A-Za-z]+))?|^conditions\[(\d+)\](?:\.config\.([A-Za-z]+))?/u

/**
 * The form's schema errors by path ("settings.cooldownMinutes", "conditions[1].config.bps") as problems, one per path;
 * a path outside the parts is left out. The fields offer only values the schema takes, so these read the same
 * whatever the schema said.
 */
export const schemaProblems = (
  errors: Readonly<Record<string, unknown>> | undefined
): ReadonlyArray<AutomationProblem> =>
  Object.keys(errors ?? {}).flatMap((path) => {
    const match = PATH.exec(path)
    if (match === null) return []
    const [, part, field, index, conditionField] = match
    return [
      new AutomationProblem({
        part: (part ?? "conditions") as Part,
        index: index === undefined ? null : Number(index),
        field: field ?? conditionField ?? null,
        message: "Pick another value."
      })
    ]
  })

/** The message of the first problem with one field of one part (`null`: the part as a whole), if any. */
export const problemAt = (
  problems: ReadonlyArray<AutomationProblem>,
  part: Part,
  index: number | null,
  field: string | null
): string | undefined =>
  problems.find((problem) => problem.part === part && problem.index === index && problem.field === field)?.message

/** Whether anything in a part keeps the draft from saving. */
export const hasProblemIn = (problems: ReadonlyArray<AutomationProblem>, part: Part): boolean =>
  problems.some((problem) => problem.part === part)
