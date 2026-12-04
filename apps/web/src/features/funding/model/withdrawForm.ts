// The withdrawal form's checks, as schemas the form validates with: the recipient a Base address or a name, the
// amount USDC within your cash. Each issue's message is the sentence the field says.
import { Usdc } from "@bluechip/domain/market/Units"
import * as Schema from "effect/Schema"
import { recipientInput } from "./recipient.ts"

/** The To field: empty while typing starts, else a Base address or a name (`recipientInput`). */
export const withdrawRecipientSchema = Schema.toStandardSchemaV1(
  Schema.String.check(Schema.makeFilter((text) => {
    const input = recipientInput(text)
    return input._tag === "invalid" ? input.problem : true
  }))
)

/** An amount field: nothing yet, or USDC no more than `cash`. */
export const withdrawAmountSchema = (cash: bigint) =>
  Schema.toStandardSchemaV1(
    Schema.NullOr(Usdc).check(Schema.makeFilter((amount) => amount === null || amount <= cash || "Lower the amount."))
  )
