import { createFileRoute } from "@tanstack/react-router"
import { StocksPage } from "../../pages/surfaces/stocks.tsx"

export const Route = createFileRoute("/surfaces/stocks")({ component: StocksPage })
