/**
 * @since 0.0.0
 */
import * as Predicate from "effect/Predicate"
import * as Schema from "effect/Schema"

/**
 * A step on the devnet failed: a node or the bundler refused a request, a transaction reverted, or the capture found
 * the chain other than it expects (`operation` says which step).
 *
 * @stability unstable
 * @category errors
 * @since 0.0.0
 */
export class DevnetError extends Schema.TaggedError<DevnetError>("@bluechip/devnet/DevnetError")("DevnetError", {
  operation: Schema.String,
  cause: Schema.Defect()
}) {
  override get message(): string {
    const cause = Predicate.hasProperty(this.cause, "message") && Predicate.isString(this.cause.message)
      ? this.cause.message
      : Predicate.isString(this.cause)
      ? this.cause
      : "failed"
    return `${this.operation}: ${cause}`
  }
}
