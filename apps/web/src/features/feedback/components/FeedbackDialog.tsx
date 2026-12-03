import { FeedbackKind } from "@bluechip/domain/feedback/Feedback"
import type { RequestId } from "@bluechip/domain/Ids"
import { Button } from "@bluechip/ui/components/button"
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@bluechip/ui/components/dialog"
import { Field, FieldError, FieldLabel, Form } from "@bluechip/ui/components/field"
import { Textarea } from "@bluechip/ui/components/textarea"
import { toast } from "@bluechip/ui/components/toast"
import { ToggleGroup, ToggleGroupItem } from "@bluechip/ui/components/toggle-group"
import { useAtom, useAtomSet } from "@effect/atom-react/Hooks"
import { useForm } from "@tanstack/react-form"
import { useLocation } from "@tanstack/react-router"
import * as Predicate from "effect/Predicate"
import * as Schema from "effect/Schema"
import { useState } from "react"
import { type FeedbackAsked, feedbackDialogAtom, giveFeedbackAtom } from "../../../atoms/feedback.ts"
import { useFieldErrors } from "../../../hooks/useFieldErrors.ts"
import { askFor, KINDS } from "../model/feedbackWords.ts"

const Written = Schema.Struct({
  kind: FeedbackKind,
  text: Schema.Trim.check(
    Schema.isMinLength(1, { message: "Write a few words, so we know what to look at." }),
    Schema.isMaxLength(2000, { message: "Keep it to 2,000 characters." })
  )
})

/**
 * Writing to bluechip's team, mounted once for every signed-in page; `feedbackDialogAtom` opens it, on what was on
 * screen (an answer, an agent). It sends what you write with the page you're on, so the team can see it too.
 */
export function FeedbackDialog() {
  const [asked, setAsked] = useAtom(feedbackDialogAtom)

  return (
    <Dialog open={asked !== null} onOpenChange={(open) => !open && setAsked(null)}>
      <DialogContent className="max-w-[520px]">
        {asked === null ? null : <FeedbackForm asked={asked} onSent={() => setAsked(null)} />}
      </DialogContent>
    </Dialog>
  )
}

function FeedbackForm({ asked, onSent }: Readonly<{ asked: FeedbackAsked; onSent: () => void }>) {
  const give = useAtomSet(giveFeedbackAtom, { mode: "promise" })
  const { pathname } = useLocation()
  // One request id for the dialog, so sending again after a failure is the same feedback.
  const [requestId] = useState(() => crypto.randomUUID() as RequestId)
  const [problem, setProblem] = useState<string | null>(null)
  const form = useForm({
    defaultValues: { kind: asked.kind ?? (asked.rating === "down" ? "wrong" : "broken"), text: "" },
    validators: { onSubmit: Schema.toStandardSchemaV1(Written) },
    onSubmit: async ({ value }) => {
      setProblem(null)
      await give({
        payload: {
          requestId,
          kind: value.kind,
          rating: asked.rating,
          text: value.text.trim(),
          about: asked.about,
          path: pathname
        }
      }).then(
        () => {
          toast.success("Thanks, bluechip's team will read it.")
          onSent()
        },
        (error: unknown) =>
          setProblem(
            Predicate.isTagged(error, "Conflict") ?
              "That's a lot of feedback for one day. Send more tomorrow." :
              "It didn't send. Try again in a moment."
          )
      )
    }
  })
  const errors = useFieldErrors(form)

  return (
    <Form aria-label="Send feedback" errors={errors} onFormSubmit={() => void form.handleSubmit()}>
      <DialogHeader>
        <DialogTitle>{asked.rating === "down" ? "What went wrong?" : "Send feedback"}</DialogTitle>
        <DialogDescription>
          bluechip's team reads every message. It goes with the page you're on, so we can see what you saw.
        </DialogDescription>
      </DialogHeader>
      <DialogBody className="grid gap-4">
        {asked.rating === "down" ? null : (
          <form.Field name="kind">
            {(field) => (
              <ToggleGroup
                variant="outline"
                size="sm"
                aria-label="What it is"
                value={[field.state.value]}
                onValueChange={(picked) => {
                  const kind = KINDS.find((each) => each.kind === picked.at(-1))?.kind
                  if (kind !== undefined) field.handleChange(kind)
                }}
                className="flex flex-wrap gap-1.5"
              >
                {KINDS.map((each) => (
                  <ToggleGroupItem key={each.kind} value={each.kind} className="bg-white px-2.5">
                    {each.label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            )}
          </form.Field>
        )}
        <form.Subscribe selector={(state) => state.values.kind}>
          {(kind) => (
            <form.Field name="text">
              {(field) => (
                <Field name="text">
                  <FieldLabel>{askFor(kind, asked.rating)}</FieldLabel>
                  <Textarea
                    value={field.state.value}
                    onChange={(event) => field.handleChange(event.currentTarget.value)}
                    onBlur={field.handleBlur}
                    rows={4}
                    maxLength={2000}
                  />
                  <FieldError />
                </Field>
              )}
            </form.Field>
          )}
        </form.Subscribe>
        {problem === null ? null : <p role="alert" className="text-label-sm font-medium text-loss">{problem}</p>}
      </DialogBody>
      <DialogFooter>
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(sending) => <Button type="submit" loading={sending}>Send</Button>}
        </form.Subscribe>
      </DialogFooter>
    </Form>
  )
}
