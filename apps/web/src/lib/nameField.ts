// Where a handle typed into a name field stands: nothing typed, a rule it breaks (known at once, before the server is
// asked), the name you already have, being checked, free, taken, or the server can't say right now.
import type { HandleProblem } from "@bluechip/domain/names/Handle"
import type { HandleStatus } from "@bluechip/domain/names/Name"

export type NameFieldState =
  | { readonly _tag: "idle" }
  | { readonly _tag: "checking"; readonly handle: string }
  | { readonly _tag: "available"; readonly handle: string }
  | { readonly _tag: "taken"; readonly handle: string }
  | { readonly _tag: "refused"; readonly handle: string; readonly reason: HandleProblem }
  | { readonly _tag: "yours"; readonly handle: string }
  | { readonly _tag: "unavailable"; readonly handle: string }

/** What the server last said about a handle: still asking, an answer, or that names can't be reached. */
export interface ServerCheck {
  readonly handle: string
  readonly answer: "waiting" | "unavailable" | HandleStatus
}

/**
 * The field's state from the handle as typed (`local`, ENSIP-15 normalised and checked against bluechip's rules), the
 * server's latest check, your current handle and the handles a claim just found taken.
 */
export const nameFieldState = (input: {
  readonly local: { readonly handle: string; readonly problem: HandleProblem | null }
  readonly server: ServerCheck
  readonly current: string | null
  readonly taken: ReadonlyArray<string>
}): NameFieldState => {
  const { handle, problem } = input.local
  if (handle === "") return { _tag: "idle" }
  if (problem !== null) return { _tag: "refused", handle, reason: problem }
  if (handle === input.current) return { _tag: "yours", handle }
  if (input.taken.includes(handle)) return { _tag: "taken", handle }
  if (input.server.handle !== handle || input.server.answer === "waiting") return { _tag: "checking", handle }

  const answer = input.server.answer
  if (answer === "unavailable") return { _tag: "unavailable", handle }
  if (answer === "available") return { _tag: "available", handle }
  if (answer === "taken") return { _tag: "taken", handle }
  return { _tag: "refused", handle, reason: answer }
}
