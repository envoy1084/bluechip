// Your public profile in Settings, in the app's words: what it shows, and why a bio wasn't saved.
import type { BioProblem } from "@bluechip/domain/names/Profile"

/** While it's off: what making it public shows. */
export const PROFILE_OFF =
  "A page at your name with your bio and public agents, to share. Never your money. Off until you turn it on."

/** While it's on. */
export const PROFILE_ON = "Anyone with the link can see it."

/** Why the bio can't be saved as typed. */
export const bioProblemText = (problem: BioProblem): string =>
  problem === "tooLong" ?
    "Keep it to 160 characters." :
    problem === "staffWords" ?
    "Leave out words that sound like bluechip's staff, such as official or support." :
    "Leave out links and web addresses."

/** Why a change didn't save: the bio's problem, no name to carry it, or something else. */
export const profileSaveProblem = (reason: BioProblem | "noName" | null): string =>
  reason === null ?
    "We couldn't save that. Try again." :
    reason === "noName" ?
    "Claim a name first: your profile lives at it." :
    bioProblemText(reason)
