import { History } from "lucide-react";
import { Card, EmptyState, LinkTabs, PageHeader, Pill, SubText, Table, tableStyles } from "@/components/ui";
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
    <>
      <PageHeader title="Change log" description="Every change in the app: who made it, when, what it was before and after, and why. Settings changes can be restored in one click." />
      <LinkTabs
        label="Filter changes"
        tabs={FILTERS.map((f) => ({ href: f.source ? `/change-log?source=${f.source}` : "/change-log", label: f.label, current: f === active }))}
      />
      <Card padded={false} style={{ marginTop: "var(--space-5)" }}>
        {entries.length === 0 ? (
          <EmptyState icon={<History size={22} />} title={active.source ? `No ${active.label} changes yet` : "No changes yet"}>
            Changes to settings, budgets and clients show up here as they happen.
          </EmptyState>
        ) : (
          <Table>
            <thead>
              <tr><th>When</th><th>Who</th><th>What changed</th><th>Before → after</th><th>Why</th><th><span className="sr-only">Actions</span></th></tr>
            </thead>
            <tbody>
              {entries.map((e) => {
                const v = view(e, byId);
                return (
                  <tr key={e.id}>
                    <td style={{ whiteSpace: "nowrap" }}>{v.when}</td>
                    <td>{v.who}<SubText>{v.source}</SubText></td>
                    <td>
                      {v.action === "restored" && <><Pill status="brand" dot={false}>Restored</Pill>{" "}</>}
                      {v.what}
                      <SubText>{v.where}</SubText>
                    </td>
                    <td style={{ whiteSpace: "nowrap" }}>{v.before} → <strong>{v.after}</strong></td>
                    <td>{v.reason}{v.restoredNote && <SubText>{v.restoredNote}</SubText>}</td>
                    <td className={tableStyles.actions}>
                      <ChangeDetails change={v} canRestore={canRestore} />
                      {canRestore && v.restorable && <RestoreButton change={v} />}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
