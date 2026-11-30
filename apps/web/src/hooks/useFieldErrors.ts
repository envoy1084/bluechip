import { type AnyFormApi, useSelector } from "@tanstack/react-form"

type FieldErrors = Readonly<Record<string, string>>

const sameErrors = (a: FieldErrors, b: FieldErrors) => {
  const names = Object.keys(a)
  return names.length === Object.keys(b).length && names.every((name) => a[name] === b[name])
}

/**
 * A form's first error for each field, by the field's name: what `@bluechip/ui`'s `Form` shows under each `Field`
 * (its `errors`), so a form kept by `@tanstack/react-form` keeps the kit's look.
 */
export const useFieldErrors = (form: AnyFormApi): FieldErrors =>
  useSelector(
    form.store,
    (state: AnyFormApi["state"]): FieldErrors =>
      Object.fromEntries(
        Object.entries(state.fieldMeta).flatMap(([name, meta]) => {
          const first: unknown = meta?.errors[0]
          if (first === undefined || first === null) return []
          return [[name, typeof first === "string" ? first : String((first as { message?: unknown }).message ?? first)]]
        })
      ),
    { compare: sameErrors }
  )
