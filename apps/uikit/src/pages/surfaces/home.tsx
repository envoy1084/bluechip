import { KitPage } from "../../kit/Page.tsx"
import { HomeScreenSection } from "./home/HomeScreen.tsx"
import { HomeSections } from "./home/HomeSections.tsx"

export function HomePage() {
  return (
    <KitPage
      title="Home"
      intro="Where you land after signing in: the day and the market, your money, what needs you, your first steps, and what's coming up and moving today. Every example here is made up."
    >
      <HomeScreenSection />
      <HomeSections />
    </KitPage>
  )
}
