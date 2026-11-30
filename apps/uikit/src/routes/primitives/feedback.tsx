import { createFileRoute } from "@tanstack/react-router"
import { FeedbackPage } from "../../pages/primitives/feedback.tsx"

export const Route = createFileRoute("/primitives/feedback")({ component: FeedbackPage })
