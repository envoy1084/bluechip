import { useState } from "react"
import { useInterval } from "usehooks-ts"

/** The time now, read again every `everyMs`. */
export const useNow = (everyMs: number): Date => {
  const [now, setNow] = useState(() => new Date())
  useInterval(() => setNow(new Date()), everyMs)
  return now
}
