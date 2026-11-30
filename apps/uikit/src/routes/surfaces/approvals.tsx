import { createFileRoute } from "@tanstack/react-router"
import { ApprovalsPage } from "../../pages/surfaces/approvals.tsx"

export const Route = createFileRoute("/surfaces/approvals")({ component: ApprovalsPage })
