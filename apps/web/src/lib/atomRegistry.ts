// The browser's one atom registry, made here rather than inside React so the router's loaders can fill it: a page's
// data is read before the page shows (and on hover, as the router preloads), so its view transition captures it
// ready instead of a skeleton that fills in a moment later.
import { scheduleTask } from "@effect/atom-react/RegistryContext"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import type * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

/** The registry every component of the page reads from, for the browser session. */
export const browserRegistry = AtomRegistry.make({ scheduleTask })

// A page's data is kept this long after a preload, so going there (or back) within it shows what was read.
const KEEP_MS = 30_000
// How long a page waits for its data before showing with its loading state: a slow answer never holds it up.
const WAIT_MS = 1_000

const ready = (atom: Atom.Atom<AsyncResult.AsyncResult<unknown, unknown>>): Promise<void> =>
  new Promise((resolve) => {
    const release = browserRegistry.mount(atom)
    setTimeout(release, KEEP_MS)
    if (!AsyncResult.isInitial(browserRegistry.get(atom))) return resolve()

    let stop = () => {}
    const timer = setTimeout(() => {
      stop()
      resolve()
    }, WAIT_MS)
    stop = browserRegistry.subscribe(atom, (result) => {
      if (AsyncResult.isInitial(result)) return
      clearTimeout(timer)
      stop()
      resolve()
    })
  })

/**
 * A route's `loader`: reads the atoms its screen needs first, resolving once each has an answer (or a second has
 * passed), and keeps them for a while.
 */
export const preload = (
  atoms: ReadonlyArray<Atom.Atom<AsyncResult.AsyncResult<unknown, unknown>>>
): Promise<void> => Promise.all(atoms.map(ready)).then(() => undefined)

/**
 * Once another account is signed in (signing in, or signing up, in a tab an earlier account used): every atom the page
 * holds is read again, so nothing the earlier account read is shown. Its nodes are kept, so what's on screen keeps
 * updating; a registry `reset` would cut mounted components off.
 */
export const readAllAgain = (): void => {
  for (const atom of browserRegistry.getNodes().keys()) {
    if (typeof atom !== "string") browserRegistry.refresh(atom)
  }
}
