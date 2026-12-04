import { NotFound } from "@bluechip/domain/Errors"
import { RequestId, type UserId } from "@bluechip/domain/Ids"
import { AdminReasonField } from "@bluechip/ui/bluechip/admin-reason-field"
import { Alert, AlertDescription } from "@bluechip/ui/components/alert"
import { Button } from "@bluechip/ui/components/button"
import { Field, FieldLabel, Form } from "@bluechip/ui/components/field"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@bluechip/ui/components/select"
import { useAtomSet } from "@effect/atom-react/Hooks"
import { useForm } from "@tanstack/react-form"
import { useState } from "react"
import { useFieldErrors } from "../../../hooks/useFieldErrors.ts"
import { moderateNameAtom } from "../atoms/admin.ts"
import { type AdminRole, changeBlocked } from "../model/adminAccess.ts"
import { reasonProblem } from "../model/adminReason.ts"
import { SupportNote } from "./SupportNote.tsx"

type Removal = "bio" | "name"

const REMOVALS: ReadonlyArray<{ readonly value: Removal; readonly label: string }> = [
  { value: "bio", label: "Their public profile's bio" },
  { value: "name", label: "Their name under bchip.eth" }
]

const DONE: Readonly<Record<Removal, string>> = {
  bio: "Their bio is gone from their profile.",
  name: "Their name is deleted. Anyone may claim it again."
}

/**
 * A user's name, for abuse: clear their public profile's bio, or delete their name (it stops pointing to their account,
 * and anyone may claim it). Each with why, in their audit log. Support may only look.
 */
export function NameModeration({ userId, role }: Readonly<{ userId: UserId; role: AdminRole }>) {
  const moderate = useAtomSet(moderateNameAtom, { mode: "promise" })
  const [outcome, setOutcome] = useState<{ readonly ok: boolean; readonly text: string } | null>(null)
  const blocked = changeBlocked(role)
  const form = useForm({
    defaultValues: { remove: "bio" as Removal, reason: "" },
    onSubmit: ({ formApi, value }) => {
      setOutcome(null)
      return moderate({
        params: { id: userId },
        payload: { requestId: RequestId.make(crypto.randomUUID()), remove: value.remove, reason: value.reason.trim() }
      }).then(
        () => {
          setOutcome({ ok: true, text: DONE[value.remove] })
          formApi.reset()
        },
        (error: unknown) =>
          setOutcome({
            ok: false,
            text: error instanceof NotFound ?
              "They have no name, so there's nothing to remove." :
              "We couldn't remove it. Nothing changed. Try again."
          })
      )
    }
  })
  const errors = useFieldErrors(form)

  return (
    <section aria-labelledby="name-moderation" className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="name-moderation" className="text-[17px] font-semibold tracking-[-0.02em]">Their name</h2>
        {blocked === null ? null : <SupportNote />}
      </div>
      <Form
        aria-label="Remove from their name"
        className="gap-4 rounded-lg bg-white p-5 shadow-e2"
        errors={errors}
        onFormSubmit={() => void form.handleSubmit()}
      >
        <form.Field name="remove">
          {(field) => (
            <Field>
              <FieldLabel>Remove</FieldLabel>
              <Select
                items={REMOVALS}
                value={field.state.value}
                disabled={blocked !== null}
                onValueChange={(next) => next !== null && field.handleChange(next)}
              >
                <SelectTrigger className="w-full sm:w-[280px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {REMOVALS.map((each) => <SelectItem key={each.value} value={each.value}>{each.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
          )}
        </form.Field>
        <form.Field name="reason" validators={{ onSubmit: ({ value }) => reasonProblem(value, "change") ?? undefined }}>
          {(field) => (
            <AdminReasonField
              value={field.state.value}
              onValueChange={field.handleChange}
              placeholder="Impersonates a company"
              disabled={blocked !== null}
            />
          )}
        </form.Field>
        {outcome === null ? null : (
          <Alert variant={outcome.ok ? "success" : "warning"}>
            <AlertDescription>{outcome.text}</AlertDescription>
          </Alert>
        )}
        <form.Subscribe selector={(state) => [state.values.remove, state.isSubmitting] as const}>
          {([remove, saving]) => (
            <Button
              type="submit"
              variant="danger"
              className="justify-self-start"
              loading={saving}
              disabled={blocked !== null}
            >
              {remove === "bio" ? "Remove their bio" : "Delete their name"}
            </Button>
          )}
        </form.Subscribe>
      </Form>
    </section>
  )
}
