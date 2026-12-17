import Link from "next/link";
import { Inbox } from "lucide-react";
import { Button, Card, EmptyState, FilterForm, LinkTabs, PageHeader, Pill, Select, StatusDot, SubText, TabCount } from "@/components/ui";
import { CHANNEL_ICON } from "@/components/channel-icon-map";
import { can } from "@/lib/auth/permissions";
import { money } from "@/lib/budget-edit";
import { formatWhen } from "@/lib/format";
import { heldView } from "@/lib/hubspot-changes";
import type { BudgetEdit, HeldChange } from "@/server/deps";
import { writeBackOff } from "@/server/budget/edit";
import { pageUserWith } from "@/server/page-access";
import { supabaseDeps } from "@/server/supabase-deps";
import { RetryWrite } from "../clients/[id]/retry-write";
import { ConfirmHeld } from "./confirm-held";
import { TimeTravel } from "./time-travel";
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

type Row = { key: string; clientId: string; client: string; am: string | null; tone: "critical" | "over" | "under" | "on-track" | "neutral"; title: string; detail: string; tag?: React.ReactNode; when: string; at: string; action: React.ReactNode };

/**
 * Budget changes, laid out as the prototype's: Waiting / Scheduled / Done tabs with counts,
 * the account manager dropdown on the right (a dropdown everywhere, Austin 16 Dec), then one row per item with its action. Ticket #13 lists HubSpot
 * writes that failed (Retry) and changes scheduled for a later day; ticket #14 lists big HubSpot
 * changes (and ones that clash with a scheduled change) waiting, with Confirm, which opens the
 * confirm screen (Keep old or Confirm new), and the escalation once they've waited a day.
 */
export default async function BudgetChangesPage({ searchParams }: { searchParams: Promise<{ tab?: string; am?: string }> }) {
  const user = await pageUserWith("board.view");
  const q = await searchParams;
  const tab: Tab = TABS.find((t) => t.id === q.tab)?.id ?? "waiting";
  const deps = await supabaseDeps();
  const [clients, deals, edits, held, off, users, testMode] = await Promise.all([deps.clients.list(), deps.deals.list(), deps.budgetEdits.list(), deps.budgetEdits.held(), writeBackOff(deps), deps.users.list(), deps.testMode()]);
  const now = deps.now();
  const canEdit = can(user.role, "budgets.write");
  const contacts = users.filter((u) => u.active && u.isEscalationContact).map((u) => u.name ?? u.email);
  const nameOf = (id: string) => clients.find((c) => c.id === id);

  const heldRow = (h: HeldChange): Row => {
    const v = heldView(h, nameOf(h.clientId), deals, edits);
    const head = `HubSpot changed ${v.label === "Monthly budget" ? "the monthly budget" : v.label} ${money(h.oldValue ?? 0)} → ${money(h.newValue ?? 0)}`;
    const by = h.changedBy ? `by ${h.changedBy} in HubSpot` : "in HubSpot";
    if (h.status !== "waiting") {
      return {
        key: `h${h.id}`,
        clientId: h.clientId,
        client: v.clientName,
        am: v.am,
        tone: "neutral",
        title: head,
        detail: `${h.status === "confirmed" ? "Confirmed" : h.resolvedBy === "HubSpot" ? "Set back" : `Kept ${money(h.oldValue ?? 0)}`}${h.resolvedBy && h.resolvedBy !== "HubSpot" ? ` by ${h.resolvedBy}` : ""}${h.reason ? `: "${h.reason}"` : ""}`,
        tag: <Pill status={h.status === "confirmed" ? "on-track" : "neutral"} dot={false}>{h.status === "confirmed" ? "Confirmed" : "Kept current"}</Pill>,
        when: h.resolvedAt ? ago(h.resolvedAt, now) : "",
        at: h.resolvedAt ?? h.createdAt,
        action: null,
      };
    }
    return {
      key: `h${h.id}`,
      clientId: h.clientId,
      client: v.clientName,
      am: v.am,
      // Amber while it waits; red once it has escalated (it needs someone today).
      tone: h.escalatedAt ? "critical" : "over",
      title: `${head} (${v.words})`,
      detail: v.conflict
        ? `${by} · conflicts with ${v.conflict.by}'s change to ${v.conflict.amount === null ? "a new amount" : money(v.conflict.amount)} scheduled for ${day(v.conflict.day)}`
        : `${by} · pacing stays on ${money(h.oldValue ?? 0)} until it's decided`,
      tag: (
        <>
          {v.conflict && <Pill status="under" dot={false}>Conflicts with a scheduled change</Pill>}
          {h.escalatedAt && <Pill status="over" dot={false}>{`Escalated${h.reminders ? `, reminded ${h.reminders}×` : ""}`}</Pill>}
        </>
      ),
      when: ago(h.createdAt, now),
      at: h.createdAt,
      action: <ConfirmHeld held={v} icon={v.channel ? CHANNEL_ICON[v.channel] : null} writeBackOff={off} contacts={contacts} canEdit={canEdit} />,
    };
  };
  const editRow = (e: BudgetEdit): Row => {
    const c = nameOf(e.clientId);
    const base = { key: `e${e.id}`, clientId: e.clientId, client: c?.name ?? "Unknown client", am: c?.accountManager ?? null };
    if (e.status === "failed")
      return { ...base, tone: "critical", title: "HubSpot didn't save the last budget change", detail: `${what(e)}. ${e.error ?? ""} Pacing uses the app's last confirmed amount meanwhile.`, when: ago(e.createdAt, now), at: e.createdAt, action: canEdit ? <RetryWrite editId={e.id} size="md" /> : null };
    if (e.status === "scheduled")
      return { ...base, tone: "under", title: `${what(e)} from ${day(e.effectiveFrom)}`, detail: `by ${e.actorName} · "${e.reason}"`, tag: <Pill status="under" dot={false}>{e.hubspotResult.replace(/^Scheduled: /, "")}</Pill>, when: day(e.effectiveFrom), at: e.effectiveFrom, action: null };
    return {
      ...base,
      tone: e.status === "cancelled" ? "neutral" : "on-track",
      title: what(e),
      detail: `${e.resolvedFrom === "failed" ? "Retried" : "Scheduled"} · ${e.hubspotResult}${e.resolvedAt ? ` · ${formatWhen(e.resolvedAt)}` : ""}`,
      when: e.resolvedAt ? ago(e.resolvedAt, now) : "",
      at: e.resolvedAt ?? e.createdAt,
      action: null,
    };
  };

  const all: Record<Tab, Row[]> = {
    // Oldest first, like the prototype: what has waited longest is on top.
    waiting: [...held.filter((h) => h.status === "waiting").map(heldRow), ...edits.filter((e) => e.status === "failed").map(editRow)].sort((a, b) => a.at.localeCompare(b.at)),
    scheduled: edits.filter((e) => e.status === "scheduled").sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom)).map(editRow),
    done: [...held.filter((h) => h.status !== "waiting").map(heldRow), ...edits.filter((e) => e.resolvedFrom !== null).map(editRow)].sort((a, b) => b.at.localeCompare(a.at)),
  };
  const ams = [...new Set(clients.map((c) => c.accountManager).filter((a): a is string => !!a))].sort();
  const am = q.am && ams.includes(q.am) ? q.am : "";
  const filter = (rows: Row[]) => (am ? rows.filter((r) => r.am === am) : rows);
  const href = (t: Tab) => `/budget-changes?${new URLSearchParams({ ...(t !== "waiting" ? { tab: t } : {}), ...(am ? { am } : {}) })}`.replace(/\?$/, "");
  const rows = filter(all[tab]);

  return (
    <>
      <PageHeader title="Budget changes" description="Big HubSpot changes waiting for confirmation, and HubSpot errors." actions={testMode && can(user.role, "jobs.runTest") ? <TimeTravel /> : undefined} />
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
            {tab === "waiting" ? "Big HubSpot changes and HubSpot write errors show up here." : tab === "scheduled" ? "Budget changes set to start on a later day wait here until then." : "Confirmed, kept, retried and applied changes show up here."}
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
                <span className={styles.tag}>{r.tag}</span>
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
