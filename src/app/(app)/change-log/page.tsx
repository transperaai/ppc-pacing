import Link from "next/link";
import { can } from "@/lib/auth/permissions";
import { formatWhen } from "@/lib/format";
import { describeSettingValue } from "@/lib/settings/describe";
import type { ChangeEntry, ChangeSource } from "@/server/deps";
import { pageUserWith } from "@/server/page-access";
import { supabaseDeps } from "@/server/supabase-deps";
import { ChangeDetails, RestoreButton, type ChangeView } from "./change-details";

const FILTERS: { label: string; source?: ChangeSource }[] = [
  { label: "All" },
  { label: "App", source: "app" },
  { label: "HubSpot", source: "hubspot" },
  { label: "System", source: "system" },
];

const SOURCE_LABELS: Record<ChangeSource, string> = { app: "App", hubspot: "HubSpot", system: "System" };

function view(e: ChangeEntry, all: Map<number, ChangeEntry>): ChangeView {
  const restoredBy = e.restoredById ? all.get(e.restoredById) : undefined;
  return {
    id: e.id,
    when: formatWhen(e.at),
    who: e.actorName,
    source: SOURCE_LABELS[e.source],
    what: e.subject,
    where: e.scopeLabel,
    action: e.action,
    before: describeSettingValue(e.settingKey, e.settingTarget, e.before),
    after: describeSettingValue(e.settingKey, e.settingTarget, e.after),
    reason: e.reason,
    restorable: e.kind === "setting" && !e.restoredById,
    restoredNote: e.restoredById ? `Restored${restoredBy ? ` by ${restoredBy.actorName} on ${formatWhen(restoredBy.at)}` : ""}` : null,
  };
}

export default async function ChangeLogPage({ searchParams }: { searchParams: Promise<{ source?: string }> }) {
  const user = await pageUserWith("changeLog.view");
  const { source } = await searchParams;
  const active = FILTERS.find((f) => f.source === source) ?? FILTERS[0];
  const entries = await (await supabaseDeps()).changeLog.list({ source: active.source });
  const byId = new Map(entries.map((e) => [e.id, e]));
  const canRestore = can(user.role, "settings.write");

  return (
    <div className="card" style={{ maxWidth: 1200 }}>
      <h1 style={{ fontSize: 22, marginTop: 0 }}>Change log</h1>
      <p className="muted">Every change in the app: who made it, when, what it was before and after, and why.</p>
      <nav className="tabs" aria-label="Filter changes">
        {FILTERS.map((f) => (
          <Link key={f.label} href={f.source ? `/change-log?source=${f.source}` : "/change-log"} aria-current={f === active ? "page" : undefined}>
            {f.label}
          </Link>
        ))}
      </nav>
      {entries.length === 0 ? (
        <p className="empty">No changes yet.</p>
      ) : (
        <table>
          <thead>
            <tr><th>When</th><th>Who</th><th>What changed</th><th>Before → after</th><th>Why</th><th /></tr>
          </thead>
          <tbody>
            {entries.map((e) => {
              const v = view(e, byId);
              return (
                <tr key={e.id}>
                  <td style={{ whiteSpace: "nowrap" }}>{v.when}</td>
                  <td>{v.who}<div className="muted">{v.source}</div></td>
                  <td>
                    {v.action === "restored" && <span className="badge">Restored</span>} {v.what}
                    <div className="muted">{v.where}</div>
                  </td>
                  <td style={{ whiteSpace: "nowrap" }}>{v.before} → <strong>{v.after}</strong></td>
                  <td>{v.reason}{v.restoredNote && <div className="muted">{v.restoredNote}</div>}</td>
                  <td>
                    <div className="row" style={{ flexWrap: "nowrap" }}>
                      <ChangeDetails change={v} canRestore={canRestore} />
                      {canRestore && v.restorable && <RestoreButton id={v.id} />}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
