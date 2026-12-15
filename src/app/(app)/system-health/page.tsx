import { pageUserWith } from "@/server/page-access";

export default async function SystemHealthPage() {
  await pageUserWith("systemHealth.view");
  return (
    <div className="card">
      <h1 style={{ fontSize: 22, marginTop: 0 }}>System health</h1>
      <p className="empty">Health checks arrive in a later update.</p>
    </div>
  );
}
