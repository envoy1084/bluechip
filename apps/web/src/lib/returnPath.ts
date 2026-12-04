// Where to go back to after signing in or up: the signed-in page a signed-out visitor was sent away from (a public
// agent's Copy this agent), kept in this tab's session storage until it's used.

const KEY = "bluechip.returnPath"

/** `path` when it's a page of this site to come back to: same-origin, not the welcome pages; else `null`. */
export const safeReturnPath = (path: string): string | null =>
  path.startsWith("/") && !path.startsWith("//") && !path.startsWith("/welcome") && !path.startsWith("/signin") ?
    path :
    null

/** Keeps `path` to come back to once signed in. */
export const rememberReturnPath = (path: string): void => {
  const safe = safeReturnPath(path)
  if (safe === null) return
  try {
    sessionStorage.setItem(KEY, safe)
  } catch {
    // Without storage, signing in lands on home as usual.
  }
}

/** The page to come back to, once: it's forgotten as it's read. */
export const takeReturnPath = (): string | null => {
  try {
    const path = sessionStorage.getItem(KEY)
    sessionStorage.removeItem(KEY)
    return path === null ? null : safeReturnPath(path)
  } catch {
    return null
  }
}
