import Link from "next/link";
import { Inbox } from "lucide-react";
import { Button, Card, EmptyState, FilterForm, LinkTabs, PageHeader, Pending, Pill, Select, StatusDot, SubText, TabCount } from "@/components/ui";
import { can } from "@/lib/auth/permissions";
import { money } from "@/lib/budget-edit";
import { formatWhen } from "@/lib/format";
import type { BudgetEdit, HeldChange } from "@/server/deps";
import { pageUserWith } from "@/server/page-access";
import { supabaseDeps } from "@/server/supabase-deps";
import { RetryWrite } from "../clients/[id]/retry-write";
import styles from "./budget-changes.module.css";

type Tab = "waiting" | "scheduled" | "done";
const TABS: { id: Tab; label: string }[] = [
  { id: "waiting", label: "Waiting" },
  { id: "scheduled", label: "Scheduled" },
  { id: "done", label: "Done" },
];

const day = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const ago = (iso: string, now: Date) => {
  const h = Math.floor((now.getTime() - Date.parse(iso)) / 3_600_000);
  return h < 1 ? "Just now" : h < 24 ? `${h} h` : `${Math.floor(h / 24)} day${Math.floor(h / 24) === 1 ? "" : "s"}`;
};
const what = (e: BudgetEdit) =>
  [...(e.totalAfter !== null ? [`Monthly budget ${money(e.totalBefore ?? 0)} → ${money(e.totalAfter)}`] : []), ...e.channels.map((c) => `${c.label} ${money(c.before ?? 0)} → ${money(c.after)}`)].join(", ") || "Dated lines";

type Row = { key: string; clientId: string; client: string; am: string | null; tone: "critical" | "over" | "under" | "on-track" | "neutral"; title: string; detail: string; tag?: string; when: string; action: React.ReactNode };

/**
 * Budget changes, laid out as the prototype's: Waiting / Scheduled / Done tabs with counts,
 * the account manager dropdown on the right (a dropdown everywhere, Austin 16 Dec), then one row per item with its action. Ticket #13 lists HubSpot
 * writes that failed (Retry) and changes scheduled for a later day; ticket #14 adds Confirm and
 * Keep for big HubSpot changes (listed here already, waiting).
 */
export default async function BudgetChangesPage({ searchParams }: { searchParams: Promise<{ tab?: string; am?: string }> }) {
  const user = await pageUserWith("board.view");
  const q = await searchParams;
  const tab: Tab = TABS.find((t) => t.id === q.tab)?.id ?? "waiting";
  const deps = await supabaseDeps();
  const [clients, deals, edits, held] = await Promise.all([deps.clients.list(), deps.deals.list(), deps.budgetEdits.list(), deps.budgetEdits.held()]);
  const now = deps.now();
  const canEdit = can(user.role, "budgets.write");
  const nameOf = (id: string) => clients.find((c) => c.id === id);

  const heldRow = (h: HeldChange): Row => {
    const c = nameOf(h.clientId);
    const d = deals.find((x) => x.id === h.dealId);
    return {
      key: `h${h.id}`,
      clientId: h.clientId,
      client: c?.name ?? "Unknown client",
      am: c?.accountManager ?? null,
      tone: h.status === "waiting" ? "over" : "neutral",
      title: `HubSpot changed ${d?.channel ? d.dealName.split(" - ").at(-1) : "the monthly budget"} ${money(h.oldValue ?? 0)} → ${money(h.newValue ?? 0)}`,
      detail: `${h.changedBy ? `by ${h.changedBy} in HubSpot` : "in HubSpot"} · pacing stays on ${money(h.oldValue ?? 0)} until it's confirmed`,
      when: ago(h.createdAt, now),
      action: h.status === "waiting" ? <Pending title="Confirm and Keep old come with ticket #14 (HubSpot budget changes: apply or hold)">Confirm</Pending> : <Pill status="neutral" dot={false}>{h.status === "confirmed" ? "Confirmed" : "Kept old"}</Pill>,
    };
  };
  const editRow = (e: BudgetEdit): Row => {
    const c = nameOf(e.clientId);
    const base = { key: `e${e.id}`, clientId: e.clientId, client: c?.name ?? "Unknown client", am: c?.accountManager ?? null };
    if (e.status === "failed")
      return { ...base, tone: "critical", title: "HubSpot didn't save the last budget change", detail: `${what(e)}. ${e.error ?? ""} Pacing uses the app's last confirmed amount meanwhile.`, when: ago(e.createdAt, now), action: canEdit ? <RetryWrite editId={e.id} size="md" /> : null };
    if (e.status === "scheduled")
      return { ...base, tone: "under", title: `${what(e)} from ${day(e.effectiveFrom)}`, detail: `by ${e.actorName} · "${e.reason}"`, tag: e.hubspotResult.replace(/^Scheduled: /, ""), when: day(e.effectiveFrom), action: null };
    return {
      ...base,
      tone: e.status === "cancelled" ? "neutral" : "on-track",
      title: what(e),
      detail: `${e.resolvedFrom === "failed" ? "Retried" : "Scheduled"} · ${e.hubspotResult}${e.resolvedAt ? ` · ${formatWhen(e.resolvedAt)}` : ""}`,
      when: e.resolvedAt ? ago(e.resolvedAt, now) : "",
      action: null,
    };
  };

  const all: Record<Tab, Row[]> = {
    waiting: [...held.filter((h) => h.status === "waiting").map(heldRow), ...edits.filter((e) => e.status === "failed").map(editRow)],
    scheduled: edits.filter((e) => e.status === "scheduled").sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom)).map(editRow),
    done: [...held.filter((h) => h.status !== "waiting").map(heldRow), ...edits.filter((e) => e.resolvedFrom !== null).map(editRow)],
  };
  const ams = [...new Set(clients.map((c) => c.accountManager).filter((a): a is string => !!a))].sort();
  const am = q.am && ams.includes(q.am) ? q.am : "";
  const filter = (rows: Row[]) => (am ? rows.filter((r) => r.am === am) : rows);
  const href = (t: Tab) => `/budget-changes?${new URLSearchParams({ ...(t !== "waiting" ? { tab: t } : {}), ...(am ? { am } : {}) })}`.replace(/\?$/, "");
  const rows = filter(all[tab]);

  return (
    <>
      <PageHeader title="Budget changes" description="Big HubSpot changes waiting for confirmation, and HubSpot errors." />
      <div className={styles.tabsRow}>
        <LinkTabs label="Budget changes" tabs={TABS.map((t) => ({ href: href(t.id), label: <>{t.label} <TabCount>{filter(all[t.id]).length}</TabCount></>, current: t.id === tab }))} />
        <FilterForm action="/budget-changes" keep={{ tab: tab !== "waiting" ? tab : undefined }}>
          <Select name="am" defaultValue={am} aria-label="Account manager" className={styles.select}>
            <option value="">All account managers</option>
            {ams.map((a) => <option key={a} value={a}>{a}</option>)}
          </Select>
        </FilterForm>
      </div>
      <Card padded={false}>
        {rows.length === 0 ? (
          <EmptyState icon={<Inbox size={22} />} title={tab === "waiting" ? "Nothing waiting" : tab === "scheduled" ? "Nothing scheduled" : "Nothing done yet"}>
            {tab === "waiting" ? "Big HubSpot changes and HubSpot write errors show up here." : tab === "scheduled" ? "Budget changes set to start on a later day wait here until then." : "Retried and applied changes show up here."}
          </EmptyState>
        ) : (
          <ul className={styles.list}>
            {rows.map((r) => (
              <li key={r.key} className={styles.item}>
                <StatusDot status={r.tone} />
                <div className={styles.who}>
                  <Link href={`/clients/${r.clientId}`} className={styles.client}>{r.client}</Link>
                  <SubText>{r.am ?? "No AM"}</SubText>
                </div>
                <div className={styles.what}>
                  <span className={styles.title}>{r.title}</span>
                  <SubText>{r.detail}</SubText>
                </div>
                <span className={styles.tag}>{r.tag && <Pill status="under" dot={false}>{r.tag}</Pill>}</span>
                <span className={styles.when}>{r.when}</span>
                <span className={styles.action}>{r.action ?? (tab === "waiting" ? <Button size="sm" disabled>Retry</Button> : null)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
