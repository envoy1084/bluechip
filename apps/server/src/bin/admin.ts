import type { AdminId } from "@bluechip/domain/Ids"
import * as NodeRuntime from "@effect/platform-node/NodeRuntime"
import * as Console from "effect/Console"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { AppConfig } from "../config/AppConfig.ts"
import { LoggingLive } from "../config/Logging.ts"
import { AdminAuth } from "../modules/admin/AdminAuth.ts"
import { Database } from "../platform/db/Database.ts"

// Admins, from the server's host only (DATABASE_URL), never through the API. An admin is added, then enrolls a passkey
// of their own from the invite's link and signs in with it; `session` is for emergencies:
//   node src/bin/admin.ts add <name> <admin|support>   adds one and prints its id
//   node src/bin/admin.ts invite <admin id>            prints a one-time enrollment link, valid 24 hours
//   node src/bin/admin.ts remove <admin id>            removes one: their sessions end, their passkeys stop working
//   node src/bin/admin.ts session <admin id>           opens a 30-minute session and prints its cookie
const [command, first, second] = process.argv.slice(2)

const usage = "usage: admin.ts add <name> <admin|support> | invite <admin id> | remove <admin id> | session <admin id>"

const program = Effect.gen(function*() {
  const auth = yield* AdminAuth
  if (command === "add" && first !== undefined && (second === "admin" || second === "support")) {
    yield* Console.log(yield* auth.add(first, second))
    return
  }
  if (command === "invite" && first !== undefined) {
    const { publicOrigin } = yield* AppConfig
    const { code, expiresAt } = yield* auth.invite(first as AdminId)
    yield* Console.log(`${publicOrigin}/admin/enroll?code=${code}  (until ${DateTime.formatIso(expiresAt)})`)
    return
  }
  if (command === "remove" && first !== undefined) {
    yield* auth.remove(first as AdminId)
    yield* Console.log(`removed ${first}`)
    return
  }
  if (command === "session" && first !== undefined) {
    const { expiresAt, token } = yield* auth.open(first as AdminId)
    yield* Console.log(`bluechip_admin=${token}  (until ${DateTime.formatIso(expiresAt)})`)
    return
  }
  yield* Console.error(usage)
  process.exitCode = 2
})

NodeRuntime.runMain(
  program.pipe(
    Effect.provide(
      Layer.mergeAll(AdminAuth.layer.pipe(Layer.provide(Database.layer)), AppConfig.layer).pipe(
        Layer.provide(LoggingLive)
      )
    )
  )
)
