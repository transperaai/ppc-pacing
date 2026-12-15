import { LayoutGrid } from "lucide-react";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { pageUserWith } from "@/server/page-access";

export default async function BoardPage() {
  await pageUserWith("board.view");
  return (
    <>
      <PageHeader title="Pacing board" />
      <Card>
        <EmptyState icon={<LayoutGrid size={22} />} title="No clients yet">
          They appear here once HubSpot is connected.
        </EmptyState>
      </Card>
    </>
  );
}
