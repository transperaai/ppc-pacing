import { History } from "lucide-react";
import { Card, Count, EmptyState, FilterForm, LinkTabs, PageHeader, Pill, SearchField, Select, SubText, Table, TabCount, Toolbar } from "@/components/ui";
import { can } from "@/lib/auth/permissions";
import { formatWhen } from "@/lib/format";
import { describeChange } from "@/lib/settings/describe";
import type { ChangeEntry, ChangeSource } from "@/server/deps";
import { pageUserWith } from "@/server/page-access";
import { supabaseDeps } from "@/server/supabase-deps";
import { ChangeDetails, type ChangeView } from "./change-details";
import styles from "./change-log.module.css";

const FILTERS: { label: string; source?: ChangeSource }[] = [
  { label: "All" },
  { label: "App", source: "app" },
  { label: "HubSpot", source: "hubspot" },
  { label: "System", source: "system" },
];

const SOURCE_LABELS: Record<ChangeSource, string> = { app: "App", hubspot: "HubSpot", system: "System" };
/** The second line under Who, as in the prototype. */
const SOURCE_LINE: Record<ChangeSource, string> = { app: "In the app", hubspot: "In HubSpot", system: "Automatic" };

/** A budget save's HubSpot result as a status pill (ticket #13). */
function hubspotPill(r: string) {
  if (r === "HubSpot: written") return <Pill status="on-track" dot={false}>HubSpot: written</Pill>;
  if (r.startsWith("HubSpot write failed")) return <Pill status="critical" dot={false}>HubSpot write failed</Pill>;
  if (r.startsWith("Scheduled")) return <Pill status="under" dot={false}>{r.replace(/ \(write-back is off\)$/, "")}</Pill>;
  if (r.startsWith("Not written")) return <Pill status="neutral" dot={false}>Not written to HubSpot</Pill>;
  return <Pill status="neutral" dot={false}>{r.replace(/ \(.*\)$/, "")}</Pill>;
}

const KIND_LABELS: Record<string, string> = { budget: "Budgets", setting: "Settings", client: "Clients", "channel deal": "Channel deals", link: "Linked accounts", kpi: "KPI targets" };
const kindLabel = (k: string) => KIND_LABELS[k] ?? k.charAt(0).toUpperCase() + k.slice(1);

const TIMES = [
  ["", "Any time"],
  ["today", "Today"],
  ["7d", "Last 7 days"],
  ["30d", "Last 30 days"],
] as const;
const SINCE: Record<string, number> = { today: 1, "7d": 7, "30d": 30 };

const melbourneDay = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Melbourne" }).format(new Date(iso));
const dayFmt = new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Melbourne", day: "numeric", month: "short" });
const timeFmt = new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Melbourne", hour: "numeric", minute: "2-digit" });

/**
 * Who/what a row is about, in the prototype's columns: the Client column names the client
 * (or "Everyone" for a normal value), and the Change column names what changed.
 */
function columns(e: ChangeEntry) {
  if (e.kind === "setting") return { client: e.scopeLabel, channel: null, change: e.subject };
  const [client, channel] = e.subject.split(" · ");
  return { client, channel: channel ?? null, change: e.scopeLabel };
}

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
    before: describeChange(e, e.before),
    after: describeChange(e, e.after),
    reason: e.reason,
    restorable: e.kind === "setting" && !e.restoredById,
    hubspot: e.hubspotResult ?? null,
    restoredNote: e.restoredById ? `Restored${restoredBy ? ` by ${restoredBy.actorName} on ${formatWhen(restoredBy.at)}` : ""}` : null,
  };
}

type Params = { source?: string; type?: string; who?: string; time?: string; q?: string };

/** Change log, laid out as the prototype's: source tabs with counts, a filter row, then one row per change with View. */
export default async function ChangeLogPage({ searchParams }: { searchParams: Promise<Params> }) {
  const user = await pageUserWith("changeLog.view");
  const p = await searchParams;
  const active = FILTERS.find((f) => f.source === p.source) ?? FILTERS[0];
  const all = await (await supabaseDeps()).changeLog.list();
  const byId = new Map(all.map((e) => [e.id, e]));
  const canRestore = can(user.role, "settings.write");

  // Type, who, time and search narrow every tab; the tab counts follow them.
  const q = (p.q ?? "").trim().toLowerCase();
  const since = SINCE[p.time ?? ""];
  const cutoff = since ? new Date(Date.now() - (since - 1) * 86_400_000) : null;
  const narrowed = all.filter(
    (e) =>
      (!p.type || e.kind === p.type) &&
      (!p.who || e.actorName === p.who) &&
      (!cutoff || melbourneDay(e.at) >= melbourneDay(cutoff.toISOString())) &&
      (!q || `${e.subject} ${e.scopeLabel} ${e.reason}`.toLowerCase().includes(q)),
  );
  const entries = narrowed.filter((e) => !active.source || e.source === active.source);
  const kinds = [...new Set(all.map((e) => e.kind))].sort();
  const people = [...new Set(all.map((e) => e.actorName))].sort();
  const keep = { type: p.type, who: p.who, time: p.time, q: p.q };
  const tabHref = (source?: ChangeSource) => {
    const s = new URLSearchParams(Object.entries({ source, ...keep }).filter(([, v]) => v) as [string, string][]);
    return `/change-log${s.size ? `?${s}` : ""}`;
  };

  return (
    <>
      <PageHeader title="Change log" description="Every change, with the old and new value, who made it and why. Nothing is overwritten." />
      <LinkTabs
        label="Filter changes"
        tabs={FILTERS.map((f) => ({
          href: tabHref(f.source),
          label: <>{f.label} <TabCount>{narrowed.filter((e) => !f.source || e.source === f.source).length}</TabCount></>,
          current: f === active,
        }))}
      />
      <FilterForm action="/change-log" keep={{ source: active.source }}>
        <Toolbar
          className={styles.toolbar}
          start={
            <>
              <Select name="type" defaultValue={p.type ?? ""} aria-label="Change type" className={styles.select}>
                <option value="">All change types</option>
                {kinds.map((k) => <option key={k} value={k}>{kindLabel(k)}</option>)}
              </Select>
              <Select name="who" defaultValue={p.who ?? ""} aria-label="Who made the change" className={styles.select}>
                <option value="">Anyone</option>
                {people.map((n) => <option key={n} value={n}>{n}</option>)}
              </Select>
              <Select name="time" defaultValue={p.time ?? ""} aria-label="When" className={styles.select}>
                {TIMES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </Select>
            </>
          }
          end={
            <>
              <Count>{entries.length} change{entries.length === 1 ? "" : "s"}</Count>
              <SearchField name="q" defaultValue={p.q ?? ""} placeholder="Search client or note" aria-label="Search client or note" />
            </>
          }
        />
      </FilterForm>
      <Card padded={false}>
        {entries.length === 0 ? (
          <EmptyState icon={<History size={22} />} title={all.length ? "No changes match" : "No changes yet"}>
            {all.length ? "Try All, Anyone, Any time or a shorter search." : "Changes to settings, budgets and clients show up here as they happen."}
          </EmptyState>
        ) : (
          <Table>
            <thead>
              <tr><th>When</th><th>Client</th><th>Change</th><th>Who</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr>
            </thead>
            <tbody>
              {entries.map((e) => {
                const v = view(e, byId);
                const c = columns(e);
                return (
                  <tr key={e.id}>
                    <td className={styles.when}>{dayFmt.format(new Date(e.at))}<SubText>{timeFmt.format(new Date(e.at))}</SubText></td>
                    <td>{c.client}{c.channel && <SubText>{c.channel}</SubText>}</td>
                    <td className={styles.change}>
                      <span className={styles.changeName}>{c.change}</span>
                      <span className={styles.beforeAfter}>{v.before} → <strong>{v.after}</strong></span>
                    </td>
                    <td>{v.who}<SubText>{SOURCE_LINE[e.source]}</SubText></td>
                    <td>
                      {v.action === "restored" && <Pill status="brand" dot={false}>Restored</Pill>}
                      {v.restoredNote && <Pill status="neutral" dot={false}>Undone</Pill>}
                      {e.hubspotResult && hubspotPill(e.hubspotResult)}
                    </td>
                    <td className={styles.view}>
                      <ChangeDetails change={v} canRestore={canRestore} />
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
