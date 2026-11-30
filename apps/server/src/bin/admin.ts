import type { AdminId } from "@bluechip/domain/Ids"
import * as NodeRuntime from "@effect/platform-node/NodeRuntime"
import * as Console from "effect/Console"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { LoggingLive } from "../config/Logging.ts"
import { AdminAuth } from "../modules/admin/AdminAuth.ts"
import { Database } from "../platform/db/Database.ts"

// Admins, from the server's host only (DATABASE_URL), never through the API:
//   node src/bin/admin.ts add <name> <admin|support>   adds one and prints its id
//   node src/bin/admin.ts session <admin id>           opens a 30-minute session and prints its cookie
const [command, first, second] = process.argv.slice(2)

const program = Effect.gen(function*() {
  const auth = yield* AdminAuth
  if (command === "add" && first !== undefined && (second === "admin" || second === "support")) {
    yield* Console.log(yield* auth.add(first, second))
    return
  }
  if (command === "session" && first !== undefined) {
    const { expiresAt, token } = yield* auth.open(first as AdminId)
    yield* Console.log(`bluechip_admin=${token}  (until ${DateTime.formatIso(expiresAt)})`)
    return
  }
  yield* Console.error("usage: admin.ts add <name> <admin|support> | admin.ts session <admin id>")
  process.exitCode = 2
})

NodeRuntime.runMain(
  program.pipe(Effect.provide(AdminAuth.layer.pipe(Layer.provide(Database.layer), Layer.provide(LoggingLive))))
)
