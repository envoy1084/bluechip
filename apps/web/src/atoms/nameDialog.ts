import * as Atom from "effect/reactivity/Atom"

/** Whether Your name is open (claim, change or remove your name, and your public profile). Any page can open it. */
export const nameDialogAtom = Atom.make(false)
