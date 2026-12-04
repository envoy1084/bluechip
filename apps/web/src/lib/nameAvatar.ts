// Where a name's avatar is read from: the server's `/art/ens/<name>`, since the app loads images only from itself and
// the server. Every name's is its ENS avatar record (a bluechip name's too), the address's butterfly showing only where
// there's no name or no avatar.
import { apiOrigin } from "./api/origin.ts"

/** The avatar to try for `name` (the address's butterfly shows when it fails), or nothing without a name. */
export const nameAvatarUrl = (name: string | null | undefined): string | undefined =>
  name == null || name === "" || name.startsWith("0x") ? undefined : `${apiOrigin}/art/ens/${encodeURIComponent(name)}`
