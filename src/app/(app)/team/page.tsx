import { pageUserWith } from "@/server/page-access";
import { supabaseDeps } from "@/server/supabase-deps";
import { TeamTable } from "./team-table";

export default async function TeamPage() {
  const me = await pageUserWith("team.view");
  const users = await (await supabaseDeps()).users.list();
  return (
    <div className="card">
      <h1 style={{ fontSize: 22, marginTop: 0 }}>Team</h1>
      <TeamTable users={users} meId={me.id} />
    </div>
  );
}
