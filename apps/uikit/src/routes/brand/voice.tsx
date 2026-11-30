import { createFileRoute } from "@tanstack/react-router"
import { VoicePage } from "../../pages/brand/voice.tsx"

export const Route = createFileRoute("/brand/voice")({ component: VoicePage })
