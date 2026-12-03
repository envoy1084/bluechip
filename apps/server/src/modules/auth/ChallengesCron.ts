import * as Cron from "effect/Cron"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { measuredCron } from "../../platform/engine/Measured.ts"
import { Challenges } from "./Challenges.ts"

/** Passkey ceremonies' challenges past their five minutes, deleted daily at 03:10 UTC. */
export const ChallengesCron = measuredCron({
  name: "auth.challenges",
  cron: Cron.parseUnsafe("10 3 * * *"),
  execute: Challenges.use((challenges) => Effect.asVoid(challenges.sweep)),
  skipIfOlderThan: Duration.hours(1)
})
