// What Remove all agents says, by what it removes: the agents with a session in force, and the sessions on the
// account bluechip didn't make.

const sessions = (count: number) => count === 1 ? "session" : "sessions"

/** The settings row's line under Remove all agents. */
export const removalRowText = (foreign: number): string =>
  foreign === 0 ?
    "They can never trade again. Your stocks and cash stay in your account." :
    `Your account holds ${foreign === 1 ? "a session" : `${foreign} sessions`} bluechip didn't make. If you didn't ` +
    "add it yourself, remove it here. Your stocks and cash stay in your account."

/** What the dialog says: before Face ID, while the removal lands, once it has, and if Base refused it. */
export interface RemovalWords {
  readonly title: string
  readonly description: string
  readonly pending: string
  readonly done: string
  readonly doneDescription: string
  readonly failed: string
}

/** The dialog's words for removing `agents` agents and `foreign` sessions bluechip didn't make. */
export const removalAsk = (agents: number, foreign: number): RemovalWords => {
  const kept = "Your stocks and cash stay where they are."
  if (agents === 0) {
    return {
      title: foreign === 1 ?
        "Remove the session bluechip didn't make?" :
        `Remove the ${foreign} sessions bluechip didn't make?`,
      description: `One Face ID removes ${foreign === 1 ? "it" : "them"} from your account, so ` +
        `${foreign === 1 ? "it" : "they"} can't act for you again. ${kept}`,
      pending: `Removing the ${sessions(foreign)}`,
      done: foreign === 1 ? "The session is removed" : "The sessions are removed",
      doneDescription: "Only what you set up in bluechip can act for your account now.",
      failed: `The ${sessions(foreign)} weren't removed`
    }
  }

  const after = {
    pending: "Removing your agents",
    done: "Every agent is removed",
    doneDescription: "None of them can trade again. Make a new one any time.",
    failed: "Your agents weren't removed"
  }
  const title = agents === 1 ? "Remove your agent?" : `Remove all ${agents} agents?`
  const description = "One Face ID takes back every agent's key, so none of them can ever trade again, and deletes " +
    "their automations."
  return foreign === 0 ?
    { title, description: `${description} ${kept}`, ...after } :
    {
      title: `${title.slice(0, -1)} and ${foreign} other ${sessions(foreign)}?`,
      description: `${description} It also removes the ${sessions(foreign)} bluechip didn't make. ${kept}`,
      ...after
    }
}

/** Why Remove all agents was refused: nothing left to remove, or an agent with another change on its way. */
export const removalConflictText = (reason: string): string =>
  reason === "nothingToRemove" ?
    "There's nothing left to remove: your agents and other sessions are already gone." :
    "An agent has another change on its way. Try again once it lands."
