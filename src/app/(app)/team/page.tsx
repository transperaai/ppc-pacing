import { PageHeader } from "@/components/ui";
import { pageUserWith } from "@/server/page-access";
import { supabaseDeps } from "@/server/supabase-deps";
import { TeamTable } from "./team-table";

export default async function TeamPage() {
  const me = await pageUserWith("team.view");
  const users = await (await supabaseDeps()).users.list();
  return (
    <>
      <PageHeader eyebrow="Admin" title="Team" description="Who can sign in, and what each person can change." />
      <TeamTable users={users} meId={me.id} />
    </>
  );
}
