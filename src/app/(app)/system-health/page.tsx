import { Activity } from "lucide-react";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { pageUserWith } from "@/server/page-access";

export default async function SystemHealthPage() {
  await pageUserWith("systemHealth.view");
  return (
    <>
      <PageHeader eyebrow="Admin" title="System health" />
      <Card>
        <EmptyState icon={<Activity size={22} />} title="Health checks arrive in a later update" />
      </Card>
    </>
  );
}
