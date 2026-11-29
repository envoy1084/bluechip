import * as NodeRuntime from "@effect/platform-node/NodeRuntime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { RoleConfig } from "./config/Role.ts"
import { roleLayer } from "./roles/Roles.ts"

NodeRuntime.runMain(Layer.launch(Layer.unwrap(Effect.map(RoleConfig, roleLayer))))
