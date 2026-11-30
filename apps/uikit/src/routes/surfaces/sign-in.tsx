import { createFileRoute } from "@tanstack/react-router"
import { SignInPage } from "../../pages/surfaces/sign-in.tsx"

export const Route = createFileRoute("/surfaces/sign-in")({ component: SignInPage })
