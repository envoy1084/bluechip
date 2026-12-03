import type { AssistantModel } from "@bluechip/domain/assistant/Models"
import { useAtomValue } from "@effect/atom-react/Hooks"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { meAtom } from "../atoms/account.ts"
import { planAtom } from "../atoms/plan.ts"

/**
 * The assistant's model for you: whether your plan lets you pick (Plus and Pro run the standard model, and may pick the
 * quick one), and the one you get unless you pick: your default, else your plan's.
 */
export function useAssistantModel(): { readonly choosable: boolean; readonly preferred: AssistantModel } {
  const plan = useAtomValue(planAtom)
  const me = useAtomValue(meAtom)
  const choosable = AsyncResult.isSuccess(plan) && plan.value.entitlements["assistant.model"] === "standard"
  const saved = AsyncResult.isSuccess(me) ? me.value.user.assistantModel : null
  return { choosable, preferred: choosable ? saved ?? "standard" : "small" }
}
