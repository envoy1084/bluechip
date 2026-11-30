import { BluechipApiClient, liveReactivityKey, systemReactivityKey } from "../lib/api/client.ts"

/** The server's release, contract version, network and clock (`GET /api/version`). */
export const versionAtom = BluechipApiClient.query("system", "version", { reactivityKeys: [liveReactivityKey] })

/**
 * What bluechip has switched off and whether the bundler answers (`GET /api/system/status`): read again after the live
 * stream reconnects, and on the banners' own interval, since a switch isn't one of your events.
 */
export const systemStatusAtom = BluechipApiClient.query("system", "status", {
  reactivityKeys: [systemReactivityKey, liveReactivityKey]
})
