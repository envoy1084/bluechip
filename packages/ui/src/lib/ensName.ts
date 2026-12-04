// An ENS name split for showing on one line: the part that may be shortened, and the parent that always shows.

// Parents people recognise, kept whole after a long name: bluechip's own and Base's.
const PARENTS = [".bchip.eth", ".base.eth"]

/**
 * `momentum.alice.bchip.eth` as `{ head: "momentum.alice", tail: ".bchip.eth" }`: the tail is a known parent, else the
 * last label (`.eth`); a name with no dot is all head.
 */
export const splitEnsName = (name: string): { readonly head: string; readonly tail: string } => {
  const parent = PARENTS.find((suffix) => name.endsWith(suffix) && name.length > suffix.length)
  if (parent !== undefined) return { head: name.slice(0, -parent.length), tail: parent }

  const dot = name.lastIndexOf(".")
  return dot <= 0 ? { head: name, tail: "" } : { head: name.slice(0, dot), tail: name.slice(dot) }
}
