import { StartClient } from "@tanstack/react-start/client"
import { startTransition, StrictMode } from "react"
import { hydrateRoot } from "react-dom/client"
import { appRedirectOf } from "./lib/appUrl.ts"
import { site } from "./lib/seo/currentSite.ts"
import { startObservability } from "./providers/AnalyticsProvider.tsx"

// The landing alone (`VITE_APP_URL`) sends any page of the app to the app's site before rendering anything. Its Caddy
// redirects them first; this covers a host that serves the shell for them anyway.
const appRedirect = appRedirectOf(site.app, location)

if (appRedirect !== null) {
  location.replace(appRedirect)
} else {
  // Preview mode (`?preview`, development only): the app runs against made-up data served in the browser, with a
  // panel to put every screen in every state. The software passkey (`?softPasskey`, development only) answers the
  // real server's passkey prompts with real keys kept in the browser; preview mode fakes its own. Vite drops this
  // branch, and both with it, from production builds.
  if (import.meta.env.DEV) {
    const { previewScenario } = await import("./preview/activation.ts")
    const { softPasskeyOn } = await import("./preview/softPasskey/activation.ts")
    const scenario = previewScenario()
    const softPasskey = softPasskeyOn()
    if (scenario !== null) await (await import("./preview/install.ts")).install(scenario)
    else if (softPasskey) (await import("./preview/softPasskey/install.ts")).install()
  }

  // The router starts the browser's view transitions and waits only for each one's update. When another navigation
  // comes before one is ready (signing out, then the redirect), the browser skips it and rejects its `ready` with an
  // AbortError that nothing awaits. That skip is expected; anything else still surfaces as an unhandled rejection.
  if (typeof document.startViewTransition === "function") {
    const start = document.startViewTransition.bind(document)
    document.startViewTransition = (...args: Parameters<typeof start>) => {
      const transition = start(...args)
      transition.ready.catch((cause: unknown) => {
        if (!(cause instanceof DOMException && cause.name === "AbortError")) throw cause
      })
      return transition
    }
  }

  // Before hydrating, so every atom's API calls are traced from the first one. Off in development and preview mode.
  await startObservability()

  startTransition(() => {
    hydrateRoot(
      document,
      <StrictMode>
        <StartClient />
      </StrictMode>
    )
  })
}
