// A user as the console names them.
import type { AdminUser } from "@bluechip/domain/api/AdminApi"

/** Their display name, or what stands in for it. */
export const userName = (user: Pick<AdminUser, "displayName">): string =>
  user.displayName === null || user.displayName.trim() === "" ? "No name given" : user.displayName
