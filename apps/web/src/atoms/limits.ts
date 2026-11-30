import type { LimitReached } from "@bluechip/domain/Errors"
import type { EntitlementKey } from "@bluechip/domain/plans/Entitlements"
import * as Option from "effect/Option"
import * as Atom from "effect/reactivity/Atom"
import { onLimitReached } from "../lib/api/limitRefusals.ts"

type Refusals = ReadonlyArray<LimitReached>

/**
 * The plan's refusals since the app opened, oldest first, one per limit: every request the plan's limits refused
 * lands here, whichever form sent it. Writing a list of limits forgets theirs (a form's notice goes with the form).
 */
export const limitRefusalsAtom: Atom.Writable<Refusals, ReadonlyArray<EntitlementKey>> = Atom.writable(
  (get): Refusals => {
    get.addFinalizer(onLimitReached((refusal) => {
      const earlier = Option.getOrElse(get.self<Refusals>(), (): Refusals => [])
      get.setSelf([...earlier.filter((other) => other.key !== refusal.key), refusal])
    }))
    return []
  },
  (ctx, forget: ReadonlyArray<EntitlementKey>) =>
    ctx.setSelf(ctx.get(limitRefusalsAtom).filter((refusal) => !forget.includes(refusal.key)))
).pipe(Atom.keepAlive)
