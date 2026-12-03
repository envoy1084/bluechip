import { RegistryContext, RegistryProvider } from "@effect/atom-react/RegistryContext"
import type { ReactNode } from "react"
import { browserRegistry } from "../lib/atomRegistry.ts"

/**
 * One atom registry for the whole app, so every component shares query results and the live stream. In the browser
 * it's the one the router's loaders fill; a server render (public pages) gets its own, never shared between requests.
 */
export function AtomProvider({ children }: Readonly<{ children: ReactNode }>) {
  if (typeof window === "undefined") return <RegistryProvider>{children}</RegistryProvider>
  return <RegistryContext.Provider value={browserRegistry}>{children}</RegistryContext.Provider>
}
