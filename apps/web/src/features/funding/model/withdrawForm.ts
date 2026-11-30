// The withdrawal form's checks, as schemas the form validates with: the address is the domain's Base address, the
// amount USDC within your cash. Each issue's message is the sentence the field says.
import { Address } from "@bluechip/domain/Ids"
import { Usdc } from "@bluechip/domain/market/Units"
import * as Schema from "effect/Schema"

/** An address field: empty while typing starts, else a Base address. */
export const withdrawAddressSchema = Schema.toStandardSchemaV1(
  Schema.String.check(Schema.makeFilter((text) =>
    text.trim() === "" || Schema.is(Address)(text.trim()) ||
    "That isn't a Base address: 0x and 40 letters or digits."
  ))
)

/** An amount field: nothing yet, or USDC no more than `cash`. */
export const withdrawAmountSchema = (cash: bigint) =>
  Schema.toStandardSchemaV1(
    Schema.NullOr(Usdc).check(Schema.makeFilter((amount) => amount === null || amount <= cash || "Lower the amount."))
  )
