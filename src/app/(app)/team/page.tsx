import { PageHeader } from "@/components/ui";
import { clientsOf } from "@/lib/team/people";
import { pageUserWith } from "@/server/page-access";
import { supabaseDeps } from "@/server/supabase-deps";
import { InviteButton, TeamTable } from "./team-table";

/** Team (F-23), laid out as the prototype's Team screen: Invite top right, role cards, then the people list. */
export default async function TeamPage() {
  const me = await pageUserWith("team.view");
  const deps = await supabaseDeps();
  const [users, clients] = await Promise.all([deps.users.list(), deps.clients.list()]);
  // The clients HubSpot gives each person as AM, for the Clients column and the Edit pop-up.
  const theirClients = Object.fromEntries(users.map((u) => [u.id, clientsOf(u, clients).map((c) => ({ id: c.id, name: c.name }))]));
  return (
    <>
      <PageHeader title="Team" description="Who can sign in with Google, and what they can do." actions={<InviteButton />} />
      <TeamTable users={users} meId={me.id} clients={theirClients} />
    </>
  );
}
