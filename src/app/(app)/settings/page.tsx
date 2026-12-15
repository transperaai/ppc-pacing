import { pageUserWith } from "@/server/page-access";

export default async function SettingsPage() {
  await pageUserWith("settings.view");
  return (
    <div className="card">
      <h1 style={{ fontSize: 22, marginTop: 0 }}>Settings</h1>
      <p className="empty">Settings arrive in a later update.</p>
    </div>
  );
}
