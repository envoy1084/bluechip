// A screen shown in its "didn't load" state retries for real in the kit: a moment of loading, then loaded.
import { useState } from "react"

/** The state to show, starting at `initial`, and Try again: `loading` for a moment, then `loaded`. */
export function useRetry<S extends string>(initial: S, loading: S, loaded: S) {
  const [state, setState] = useState<S>(initial)

  const retry = () => {
    setState(loading)
    setTimeout(() => setState(loaded), 900)
  }

  return [state, retry] as const
}
