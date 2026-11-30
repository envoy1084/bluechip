// What a signed-in admin may do: `admin` changes things, `support` only looks, and every button says so.
import type { Admin } from "@bluechip/domain/api/AdminAuthApi"

export type AdminRole = Admin["role"]

/** Why support's buttons are off, where they'd be. */
export const SUPPORT_NOTE = "Support can look, not change"

/** Why a change is off for this role, or `null` when they may make it. */
export const changeBlocked = (role: AdminRole): string | null => role === "admin" ? null : SUPPORT_NOTE

/** The role in words, for the console's header. */
export const roleLabel = (role: AdminRole): string => role === "admin" ? "Admin" : "Support"
