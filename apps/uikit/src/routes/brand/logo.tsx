import { createFileRoute } from "@tanstack/react-router"
import { LogoPage } from "../../pages/brand/logo.tsx"

export const Route = createFileRoute("/brand/logo")({ component: LogoPage })
