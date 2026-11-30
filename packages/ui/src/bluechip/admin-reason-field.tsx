import { Field, FieldDescription, FieldError, FieldLabel } from "../components/field.tsx"
import { Textarea } from "../components/textarea.tsx"

/**
 * @since 0.0.0
 * @category models
 * @stability unstable
 */
export interface AdminReasonFieldProps {
  /** The form field's name. Defaults to "reason". */
  readonly name?: string
  /** Defaults to "Reason". */
  readonly label?: string
  /** Defaults to saying where the reason goes. */
  readonly description?: string
  readonly placeholder?: string
  readonly value?: string
  readonly defaultValue?: string
  readonly onValueChange?: (reason: string) => void
  /** The most characters it takes. Defaults to 500. */
  readonly limit?: number
  readonly disabled?: boolean
  readonly className?: string
}

/**
 * The reason an admin gives for a change to someone's account (an override, a plan, a switch): required, written to
 * that person's security log beside the change. A form won't submit while it's empty or only spaces, and focus moves
 * here.
 *
 * **Example** (Raising a user's agents)
 *
 * ```tsx
 * import { AdminReasonField } from "@bluechip/ui/bluechip/admin-reason-field"
 *
 * <Form onFormSubmit={save}>
 *   <AdminReasonField placeholder="Asked for more agents for a demo" />
 * </Form>
 * ```
 *
 * @since 0.0.0
 * @category components
 * @stability unstable
 */
export function AdminReasonField(
  {
    name = "reason",
    label = "Reason",
    description = "Saved with the change in their security log.",
    placeholder,
    value,
    defaultValue,
    onValueChange,
    limit = 500,
    disabled,
    className
  }: AdminReasonFieldProps
) {
  return (
    <Field
      data-slot="admin-reason-field"
      name={name}
      validate={(entered) => String(entered ?? "").trim() === "" ? "Say why you're making this change." : null}
      {...(disabled === undefined ? {} : { disabled })}
      {...(className === undefined ? {} : { className })}
    >
      <FieldLabel required>{label}</FieldLabel>
      <Textarea
        required
        limit={limit}
        hint={<FieldDescription>{description}</FieldDescription>}
        {...(placeholder === undefined ? {} : { placeholder })}
        {...(value === undefined ? {} : { value })}
        {...(defaultValue === undefined ? {} : { defaultValue })}
        {...(onValueChange === undefined ? {} : { onChange: (event) => onValueChange(event.currentTarget.value) })}
      />
      <FieldError />
    </Field>
  )
}
