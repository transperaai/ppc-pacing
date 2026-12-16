import { PageHeader } from "@/components/ui";
import { pageUserWith } from "@/server/page-access";
import { supabaseDeps } from "@/server/supabase-deps";
import { InviteButton, TeamTable } from "./team-table";

/** Team, laid out as the prototype's Team screen: Invite top right, role cards, then the people list. */
export default async function TeamPage() {
  const me = await pageUserWith("team.view");
  const users = await (await supabaseDeps()).users.list();
  return (
    <>
      <PageHeader title="Team" description="Who can sign in with Google, and what they can do." actions={<InviteButton />} />
      <TeamTable users={users} meId={me.id} />
    </>
  );
}
