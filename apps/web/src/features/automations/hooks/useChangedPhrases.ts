import type { AutomationDescription } from "@bluechip/domain/automations/Automation"
import { useDebouncedCallback } from "@tanstack/react-pacer/debouncer"
import { useEffect, useState } from "react"
import { changedPhrases, type Phrase, phrasesOf } from "../model/phrases.ts"

// How long a phrase an edit changed stays marked in the sentence once the edits stop.
const MARKED_MS = 1600

/**
 * The sentence's phrases as `description` says them, with the ones the latest edits changed, marked until the edits
 * settle.
 */
export function useChangedPhrases(description: AutomationDescription) {
  const [said, setSaid] = useState(() => ({
    sentence: description.sentence,
    phrases: phrasesOf(description),
    changed: [] as ReadonlyArray<Phrase>
  }))
  if (said.sentence !== description.sentence) {
    const phrases = phrasesOf(description)
    setSaid({ sentence: description.sentence, phrases, changed: changedPhrases(said.phrases, phrases) })
  }

  const settle = useDebouncedCallback(() => setSaid((current) => ({ ...current, changed: [] })), { wait: MARKED_MS })
  useEffect(() => {
    if (said.changed.length > 0) settle()
  }, [said.changed, settle])

  return { phrases: said.phrases, changed: said.changed }
}
