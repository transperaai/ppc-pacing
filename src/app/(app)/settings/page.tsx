import { SlidersHorizontal } from "lucide-react";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { pageUserWith } from "@/server/page-access";

export default async function SettingsPage() {
  await pageUserWith("settings.view");
  return (
    <>
      <PageHeader eyebrow="Admin" title="Settings" />
      <Card>
        <EmptyState icon={<SlidersHorizontal size={22} />} title="Settings arrive in a later update" />
      </Card>
    </>
  );
}
