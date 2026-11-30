import { Toaster } from "@bluechip/ui/components/toast"
import { KitPage } from "../../kit/Page.tsx"
import { HomeSections } from "./home/HomeSections.tsx"

export function HomePage() {
  return (
    <KitPage title="Home" intro="Where you land after signing in.">
      <HomeSections />
      <Toaster />
    </KitPage>
  )
}
