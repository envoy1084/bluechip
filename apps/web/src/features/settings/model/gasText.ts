// Why a change of your gas setting didn't go through.
import { Forbidden } from "@bluechip/domain/Errors"

/** Why a change of gas setting didn't go through. */
export const gasChangeProblem = (error: unknown): string =>
  error instanceof Forbidden ?
    "Your plan doesn't include that gas setting. Nothing changed." :
    "We couldn't change your gas setting. Nothing changed, so try again."
