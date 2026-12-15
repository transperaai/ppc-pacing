import { pageUserWith } from "@/server/page-access";

export default async function BoardPage() {
  await pageUserWith("board.view");
  return (
    <div className="card">
      <h1 style={{ fontSize: 22, marginTop: 0 }}>Pacing board</h1>
      <p className="empty">No clients yet. They appear here once HubSpot is connected.</p>
    </div>
  );
}
