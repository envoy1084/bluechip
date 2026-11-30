// The reason an admin gives for a change or a look: required, as `AdminReason` takes it (3 to 500 characters, trimmed).

/** What's wrong with the reason for a change or a look, or `null` when it will do. */
export const reasonProblem = (reason: string, what: "change" | "look"): string | null => {
  const trimmed = reason.trim()
  if (trimmed === "") return what === "change" ? "Say why you're making this change." : "Say why you're looking."
  if (trimmed.length < 3) return "Say a little more: at least 3 characters."
  if (trimmed.length > 500) return "Keep it under 500 characters."
  return null
}
