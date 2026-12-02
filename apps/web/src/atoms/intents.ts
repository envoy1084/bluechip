import type { IntentId, TradeId } from "@bluechip/domain/Ids"
import * as Atom from "effect/reactivity/Atom"
import { BluechipApiClient, intentsReactivityKey, liveReactivityKey } from "../lib/api/client.ts"

const reactivityKeys = [intentsReactivityKey, liveReactivityKey]

/** One intent. */
export const intentAtom = Atom.family((id: IntentId) =>
  BluechipApiClient.query("intents", "intent", { params: { id }, reactivityKeys })
)

/** The trade an intent carried out: what it filled at. */
export const tradeAtom = Atom.family((id: TradeId) =>
  BluechipApiClient.query("trades", "trade", { params: { id }, reactivityKeys })
)
