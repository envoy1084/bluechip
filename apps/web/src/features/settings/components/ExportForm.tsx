import { ExportFormat, ExportKind } from "@bluechip/domain/exports/Export"
import { Button } from "@bluechip/ui/components/button"
import { Field, FieldLabel } from "@bluechip/ui/components/field"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@bluechip/ui/components/select"
import { Icon } from "@bluechip/ui/icons/icon"
import { useForm } from "@tanstack/react-form"
import * as Schema from "effect/Schema"
import { useState } from "react"
import { EXPORT_KINDS, taxYears } from "../model/exportText.ts"

/** What an export asks for: the domain's own fields of `POST /exports`. */
const ExportRequest = Schema.Struct({ kind: ExportKind, format: ExportFormat, taxYear: Schema.NullOr(Schema.Int) })

export type ExportRequest = typeof ExportRequest.Type

const FORMATS = [{ value: "csv", label: "CSV, for a spreadsheet" }, { value: "json", label: "JSON" }] as const

/** Asking for an export: what it holds, its format, and for realised profit, the tax year. */
export function ExportForm({ onRequest }: Readonly<{ onRequest: (request: ExportRequest) => Promise<void> }>) {
  const [now] = useState(() => new Date())
  const years = taxYears(now).map((year) => ({ value: year, label: String(year) }))
  const form = useForm({
    defaultValues: { kind: "trades", format: "csv", taxYear: null } as ExportRequest,
    validators: { onSubmit: Schema.toStandardSchemaV1(ExportRequest) },
    onSubmit: ({ value }) => onRequest({ ...value, taxYear: value.kind === "realisedPnl" ? value.taxYear : null })
  })

  return (
    <form
      aria-label="Ask for an export"
      className="grid gap-4 py-4"
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <form.Field name="kind">
          {(field) => (
            <Field>
              <FieldLabel>What</FieldLabel>
              <Select
                items={EXPORT_KINDS}
                value={field.state.value}
                onValueChange={(kind) => {
                  if (kind === null) return
                  field.handleChange(kind)
                  if (kind === "realisedPnl" && form.getFieldValue("taxYear") === null) {
                    form.setFieldValue("taxYear", years[1]!.value)
                  }
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EXPORT_KINDS.map((each) => <SelectItem key={each.value} value={each.value}>{each.label}
                  </SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
          )}
        </form.Field>
        <form.Field name="format">
          {(field) => (
            <Field>
              <FieldLabel>Format</FieldLabel>
              <Select
                items={FORMATS}
                value={field.state.value}
                onValueChange={(format) => format !== null && field.handleChange(format)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FORMATS.map((each) => <SelectItem key={each.value} value={each.value}>{each.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
          )}
        </form.Field>
        <form.Subscribe selector={(state) => state.values.kind === "realisedPnl"}>
          {(byYear) => (
            // Shown, and off, while it isn't needed, so nothing moves when it is.
            <form.Field name="taxYear">
              {(field) => (
                <Field>
                  <FieldLabel>Tax year</FieldLabel>
                  <Select
                    items={years}
                    value={byYear ? field.state.value : null}
                    disabled={!byYear}
                    onValueChange={(year) => year !== null && field.handleChange(year)}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Realised profit only" />
                    </SelectTrigger>
                    <SelectContent>
                      {years.map((each) => <SelectItem key={each.value} value={each.value}>{each.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </Field>
              )}
            </form.Field>
          )}
        </form.Subscribe>
      </div>
      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(submitting) => (
          <Button type="submit" variant="secondary" loading={submitting} className="justify-self-start">
            <Icon name="download" size={14} />Ask for it
          </Button>
        )}
      </form.Subscribe>
    </form>
  )
}
