import { KitPage } from "../../kit/Page.tsx"
import { CardSection, ChartSection } from "./data/charts.tsx"
import {
  AspectRatioSection,
  AvatarSection,
  CarouselSection,
  ResizableSection,
  ScrollAreaSection,
  SeparatorSection
} from "./data/layout.tsx"
import { DataTableSection, TableSection } from "./data/tables.tsx"

export function DataPage() {
  return (
    <KitPage
      title="Data"
      intro="How numbers and lists are laid out: tables and charts in tabular figures, cards around one thing, and the containers that hold them."
    >
      <TableSection />
      <DataTableSection />
      <ChartSection />
      <CardSection />
      <AvatarSection />
      <SeparatorSection />
      <ScrollAreaSection />
      <CarouselSection />
      <AspectRatioSection />
      <ResizableSection />
    </KitPage>
  )
}
