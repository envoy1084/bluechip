// An agent's journal entries as the server writes them, newest first in a page.
import { JournalEntry, type JournalRefs } from "@bluechip/domain/journal/Journal"
import * as DateTime from "effect/DateTime"

export const AGENT_ID = "agent_01kbz7m3qa7x48m2q5r9t1v3wz"

/** An entry `minutes` after 30 Nov 2026 09:00 UTC: an intent's unless `kind` says otherwise. */
export const journalEntry = (
  id: string,
  minutes: number,
  entry: string,
  refs: JournalRefs,
  kind: JournalEntry["kind"] = "intent"
): JournalEntry =>
  new JournalEntry({
    id: `journal_01kbz7m3qa7x48m2q5r9t1v3${id.padStart(2, "0")}` as JournalEntry["id"],
    agentId: AGENT_ID as JournalEntry["agentId"],
    at: DateTime.makeUnsafe(Date.UTC(2026, 10, 30, 9, minutes)),
    kind,
    entry,
    refs
  })
