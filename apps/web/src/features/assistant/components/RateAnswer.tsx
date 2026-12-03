import { ConversationId, MessageId, type RequestId } from "@bluechip/domain/Ids"
import { AnswerRating, type AnswerRatingValue } from "@bluechip/ui/bluechip/answer-rating"
import { toast } from "@bluechip/ui/components/toast"
import { useAtomSet } from "@effect/atom-react/Hooks"
import * as Schema from "effect/Schema"
import { useState } from "react"
import { feedbackDialogAtom, giveFeedbackAtom } from "../../../atoms/feedback.ts"

const isConversationId = Schema.is(ConversationId)
const isMessageId = Schema.is(MessageId)

/**
 * Thumbs under one of bluechip's answers. Up tells bluechip's team it was good, at once; down asks what went wrong,
 * in the feedback dialog, about this answer. A turn still streaming has no message id yet, so it goes without one.
 */
export function RateAnswer({ conversationId, turnId }: Readonly<{ conversationId: string | null; turnId: string }>) {
  const give = useAtomSet(giveFeedbackAtom, { mode: "promise" })
  const ask = useAtomSet(feedbackDialogAtom)
  const [rated, setRated] = useState<AnswerRatingValue>(null)
  const [sending, setSending] = useState(false)
  const [requestId] = useState(() => crypto.randomUUID() as RequestId)
  const about = {
    ...(conversationId !== null && isConversationId(conversationId) ? { conversationId } : {}),
    ...(isMessageId(turnId) ? { messageId: turnId } : {})
  }

  const rate = (rating: "up" | "down") => {
    if (rating === "down") return ask({ kind: "wrong", about, rating: "down" })
    setSending(true)
    void give({ payload: { requestId, kind: "praise", rating: "up", text: null, about, path: null } }).then(
      () => setRated("up"),
      () => toast.error("Your rating didn't send", { description: "Try again in a moment." })
    ).finally(() => setSending(false))
  }

  return <AnswerRating value={rated} onRate={rate} sending={sending} className="-ml-1.5" />
}
