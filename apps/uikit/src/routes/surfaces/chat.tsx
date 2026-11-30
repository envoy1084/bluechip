import { createFileRoute } from "@tanstack/react-router"
import { ChatPage } from "../../pages/surfaces/chat.tsx"

export const Route = createFileRoute("/surfaces/chat")({ component: ChatPage })
