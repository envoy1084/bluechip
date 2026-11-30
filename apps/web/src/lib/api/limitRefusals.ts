// Every refusal by the plan's limits, from any request: the client reports each `LimitReached` it receives here, and
// `limitRefusalsAtom` (`atoms/limits.ts`) keeps them for the forms' notices.
import type { LimitReached } from "@bluechip/domain/Errors"

type Listener = (refusal: LimitReached) => void

const listeners = new Set<Listener>()

/** Hears every refusal from now on; returns the way to stop. */
export const onLimitReached = (listener: Listener): () => void => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Tells every listener of a refusal. */
export const reportLimitReached = (refusal: LimitReached): void => {
  for (const listener of listeners) listener(refusal)
}
