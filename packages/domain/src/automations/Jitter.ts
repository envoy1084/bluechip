/**
 * A run's delay after its time comes, so automations due at the same moment (the market's open, the hour) don't all
 * run at once: the same for the same run, spread evenly over `0..max` seconds.
 *
 * @since 0.0.0
 */

/**
 * The seconds a run of `automationId` for `windowKey` waits, between 0 and `max` (FNV-1a of both).
 *
 * **Example** (The same run waits the same)
 *
 * ```ts import.meta.vitest
 * import { jitterSeconds } from "@bluechip/domain/automations/Jitter"
 *
 * jitterSeconds("automation_1", "schedule:2026-11-30T14:30:00.000Z", 120) ===
 *   jitterSeconds("automation_1", "schedule:2026-11-30T14:30:00.000Z", 120) // => true
 * ```
 *
 * @stability unstable
 * @category scheduling
 * @since 0.0.0
 */
export const jitterSeconds = (automationId: string, windowKey: string, max: number): number => {
  if (max <= 0) return 0
  let hash = 0x811c9dc5
  for (const char of `${automationId}:${windowKey}`) {
    hash ^= char.codePointAt(0)!
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash % (max + 1)
}
