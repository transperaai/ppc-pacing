"use client";
import { Fragment, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { prefetchFull } from "@/components/ui/link-tabs";
import { ArrowRight, ChevronsDownUp, ChevronsUpDown, CircleHelp, Inbox, SearchX, Target } from "lucide-react";
import {
  Avatar,
  Button,
  ButtonTabs,
  Card,
  ChannelIcon,
  Count,
  KpiChip,
  EmptyState,
  Pill,
  SearchField,
  Segmented,
  Select,
  SortHeader,
  StatusDot,
  Table,
  TabCount,
  tableStyles,
  Tag,
  Toolbar,
  Tooltip,
  Twisty,
  type Channel as IconChannel,
  type Status,
} from "@/components/ui";
import type { PaceTab, Thresholds } from "@/lib/pacing";
import type { KpiChipView } from "@/lib/kpi-view";
import styles from "./board.module.css";

/** A channel's pace as the board shows it. `clientLabel` is how a client row words it when this is its worst channel ("Critical · G −32%"). */
export type BoardPace = { label: string; tone: Status; tab: PaceTab | null; rank: number; clientLabel: string };
export type BoardChannel = { id: string; channel: string; icon: IconChannel; label: string; note: string | null; spent: number | null; budget: number; forecast: number | null; pace: BoardPace; kpis: KpiChipView[] | null };
/** `kpis.state`: "none" when no channel has a KPI on (pacing alerts only); `alerts` are its open KPI alerts in words. */
export type BoardClient = { id: string; name: string; am: string | null; channels: BoardChannel[]; needsSetup: string[]; kpis: { state: "ok" | "alerts" | "none"; alerts: string[]; tone: Status }; /** Ticket #16: an Extra running today ("Extra: Black Friday"), its reason in the tooltip. */ flight?: { tag: string; tip: string } | null; /** Ticket #14: a HubSpot change waiting on Budget changes, in words. */ waiting: string | null };

const money = (n: number | null) => (n === null ? "—" : `$${n.toLocaleString("en-AU", { maximumFractionDigits: 0 })}`);
const k = (n: number) => (n >= 1000 ? `$${(n / 1000).toLocaleString("en-AU", { maximumFractionDigits: 1 })}k` : money(n));
const first = (name: string | null) => (name ?? "No AM").split(" ")[0];

const TABS: { id: PaceTab | "all"; label: string; dot?: Status }[] = [
  { id: "all", label: "All" },
  { id: "critical", label: "Critical", dot: "critical" },
  { id: "over", label: "Over", dot: "over" },
  { id: "under", label: "Under", dot: "under" },
  { id: "on_track", label: "On track", dot: "on-track" },
];

const EMPTY: Record<PaceTab, string> = {
  critical: "No critical clients",
  over: "No clients over pace",
  under: "No clients under pace",
  on_track: "No clients on track",
};

/** The client row's pace: its worst channel among those shown (the channel filter narrows it). */
function worstOf(ls: BoardChannel[]): BoardChannel | null {
  return ls.reduce<BoardChannel | null>((w, x) => (!w || x.pace.rank > w.pace.rank ? x : w), null);
}

function sumOf(xs: (number | null)[]) {
  return xs.some((x) => x !== null) ? Math.round(xs.reduce<number>((t, x) => t + (x ?? 0) * 100, 0)) / 100 : null;
}

const sumSpent = (chs: BoardChannel[]) => sumOf(chs.map((c) => c.spent));
const sumForecast = (chs: BoardChannel[]) => sumOf(chs.map((c) => c.forecast));

const pct = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n)}%`;

/** The "?" beside Pace: the status bands, as set in Settings. */
function PaceLegend({ t }: { t: Thresholds }) {
  return (
    <Tooltip
      side="bottom"
      content={
        <span className={styles.legend}>
          <span><StatusDot status="on-track" /> On track: {pct(t.onTrackLower)} to {pct(t.onTrackUpper)} vs expected</span>
          <span><StatusDot status="under" /> Under: {pct(t.onTrackLower)} to {pct(t.criticalUnder)}</span>
          <span><StatusDot status="over" /> Over: {pct(t.onTrackUpper)} to {pct(t.criticalOver)}</span>
          <span><StatusDot status="critical" /> Critical: below {pct(t.criticalUnder)}, above {pct(t.criticalOver)}, forecast over {100 + t.forecastOver}% of budget, or no data for over a day (amber on its first day)</span>
          <span className={styles.of}>Set on Settings → Pacing.</span>
        </span>
      }
    >
      <button type="button" className={styles.help} aria-label="What the pace statuses mean" onClick={(e) => e.stopPropagation()}>
        <CircleHelp size={13} aria-hidden="true" />
      </button>
    </Tooltip>
  );
}

/** The client row's KPIs: "KPIs ok", "N KPI alerts" (listed on hover) or "No KPIs". */
function ClientKpis({ k }: { k: BoardClient["kpis"] }) {
  if (k.state === "none") return <span className={styles.of}>No KPIs</span>;
  if (k.state === "ok") return <Pill status="on-track">KPIs ok</Pill>;
  return (
    <Tooltip content={<span className={styles.legend}>{k.alerts.map((a) => <span key={a}>{a}</span>)}</span>}>
      <button type="button" className={styles.kpiAlerts} onClick={(e) => e.stopPropagation()}>
        <Pill status={k.tone}>{k.alerts.length} KPI alert{k.alerts.length === 1 ? "" : "s"}</Pill>
      </button>
    </Tooltip>
  );
}

/** A channel row's KPIs: each one on, with its value and the change vs target or 4-week average. */
function ChannelKpis({ chips }: { chips: KpiChipView[] | null }) {
  if (!chips) return <span className={styles.of}>No KPIs set</span>;
  return (
    <span className={styles.chips}>
      {chips.map((c) => <KpiChip key={c.kpi} name={c.name} value={c.value} change={c.change} good={c.good} against={c.against} alert={c.alert} title={c.title} />)}
    </span>
  );
}

/**
 * The prototype's pacing board, below the page header: status tabs with the KPI and
 * budget-change shortcuts, the AM / channel / search filters, then one row per client that
 * opens to show its channels. Rows that need attention start open. Pace and forecast come
 * from the pacing engine (ticket #9); KPIs and the KPI alerts shortcut from ticket #17.
 */
export function BoardView({ clients, thresholds, waiting }: { clients: BoardClient[]; thresholds: Thresholds; /** Ticket #14: items waiting on Budget changes (held HubSpot changes and failed writes). */ waiting: number }) {
  const router = useRouter();
  const [am, setAm] = useState("");
  const [ch, setCh] = useState("");
  const [q, setQ] = useState("");
  const [group, setGroup] = useState<"am" | "none">("none");
  const [tab, setTab] = useState<PaceTab | "all">("all");
  const [kpiOnly, setKpiOnly] = useState(false);
  const [sort, setSort] = useState<{ by: "spent" | "pace" | "forecast"; dir: "asc" | "desc" } | null>(null);
  const [open, setOpen] = useState<Record<string, boolean>>({});

  const ams = useMemo(() => [...new Set(clients.map((c) => c.am).filter((a): a is string => !!a))].sort(), [clients]);
  const channels = useMemo(() => {
    const seen = new Map<string, string>();
    clients.forEach((c) => c.channels.forEach((x) => seen.set(x.channel, x.label)));
    return [...seen].sort((a, b) => a[1].localeCompare(b[1]));
  }, [clients]);

  const linesOf = (c: BoardClient) => (ch ? c.channels.filter((x) => x.channel === ch) : c.channels);
  const tabOfClient = (c: BoardClient) => worstOf(linesOf(c))?.pace.tab ?? null;
  const rankOf = (c: BoardClient) => worstOf(linesOf(c))?.pace.rank ?? -1;
  const sortValue = (c: BoardClient, by: "spent" | "pace" | "forecast") => (by === "pace" ? rankOf(c) : by === "forecast" ? (sumForecast(linesOf(c)) ?? -1) : (sumSpent(linesOf(c)) ?? -1));
  // The AM, channel and search filters; the tab counts use exactly these (F-24).
  const filtered = clients.filter((c) => (!am || c.am === am) && (!ch || c.channels.some((x) => x.channel === ch)) && (!q || c.name.toLowerCase().includes(q.trim().toLowerCase())));
  const counts = Object.fromEntries(TABS.map((t) => [t.id, t.id === "all" ? filtered.length : filtered.filter((c) => tabOfClient(c) === t.id).length])) as Record<PaceTab | "all", number>;
  const kpiAlerting = filtered.filter((c) => c.kpis.state === "alerts").length;
  const shown = filtered
    .filter((c) => (tab === "all" || tabOfClient(c) === tab) && (!kpiOnly || c.kpis.state === "alerts"))
    // Worst first unless a heading is clicked: status, then the size of the variance.
    .sort((a, b) => (sort ? (sortValue(a, sort.by) - sortValue(b, sort.by)) * (sort.dir === "asc" ? 1 : -1) : rankOf(b) - rankOf(a)));
  const sortBy = (by: "spent" | "pace" | "forecast") => setSort(sort?.by === by && sort.dir === "desc" ? { by, dir: "asc" } : { by, dir: "desc" });
  const dirOf = (by: "spent" | "pace" | "forecast") => (sort?.by === by ? sort.dir : undefined);
  // Rows that need attention start open; on-track rows start closed (the prototype).
  // With the KPI alerts shortcut on, rows open to show the channel with the alert.
  const isOpenRow = (c: BoardClient) => open[c.id] ?? (kpiOnly || (() => { const t = tabOfClient(c); return t !== null && t !== "on_track"; })());
  const grouped = group === "am" && !am;
  const groups = grouped ? ams.concat(shown.some((c) => !c.am) ? [""] : []).map((a) => ({ a, xs: shown.filter((c) => (c.am ?? "") === a) })).filter((g) => g.xs.length) : [{ a: null as string | null, xs: shown }];
  const setAll = (v: boolean) => setOpen(Object.fromEntries(shown.map((c) => [c.id, v])));

  const row = (c: BoardClient) => {
    const isOpen = isOpenRow(c);
    const ls = linesOf(c);
    const spent = sumSpent(ls);
    const budget = ls.reduce((t, x) => t + x.budget, 0);
    const forecast = sumForecast(ls);
    const w = worstOf(ls);
    const go = () => router.push(`/clients/${c.id}`);
    return (
      <Fragment key={c.id}>
        <tr className={styles.clientRow} onClick={go} onMouseEnter={() => prefetchFull(router, `/clients/${c.id}`)} data-open={isOpen || undefined}>
          <td className={styles.tw} onClick={(e) => e.stopPropagation()}>
            <Twisty open={isOpen} label={c.name} onToggle={() => setOpen((o) => ({ ...o, [c.id]: !isOpen }))} />
          </td>
          <td>
            <Link href={`/clients/${c.id}`} className={styles.name} onClick={(e) => e.stopPropagation()}>{c.name}</Link>
            {c.waiting && (
              <Tooltip content={c.waiting}>
                <Link href="/budget-changes" className={styles.waitingIcon} aria-label={c.waiting} onClick={(e) => e.stopPropagation()}>
                  <Inbox size={14} aria-hidden="true" />
                </Link>
              </Tooltip>
            )}
            {!grouped && !am && <span className={styles.of}> · {first(c.am)}</span>}
            <span className={styles.meta}>
              <span className={styles.marks}>
                {ls.map((x) => <ChannelIcon key={x.id} channel={x.icon} size={16} label={`${x.label} · ${x.pace.label}`} />)}
              </span>
              {c.flight && <Tag title={c.flight.tip}>{c.flight.tag}</Tag>}
              {c.needsSetup.map((n) => (
                <Tag key={n} tone="warn" title="Performance Channel is empty or Other in HubSpot, so this deal isn't paced.">Needs setup: {n}</Tag>
              ))}
            </span>
          </td>
          <td className={tableStyles.num}>{money(spent)} <span className={styles.of}>/ {k(budget)}</span></td>
          <td>{w && (w.pace.tab ? <Pill status={w.pace.tone}>{w.pace.clientLabel}</Pill> : <Pill status={w.pace.tone}>{w.pace.label}</Pill>)}</td>
          <td className={tableStyles.num}>{forecast === null ? "—" : k(forecast)}</td>
          <td><ClientKpis k={c.kpis} /></td>
        </tr>
        {isOpen &&
          ls.map((x) => (
            <tr key={x.id} className={styles.channelRow} onClick={go}>
              <td />
              <td>
                <span className={styles.channel}>
                  <ChannelIcon channel={x.icon} size={20} label={x.label} />
                  {x.label}
                  {x.note && <span className={styles.of}>· {x.note}</span>}
                </span>
              </td>
              <td className={tableStyles.num}>{money(x.spent)} <span className={styles.of}>/ {k(x.budget)}</span></td>
              <td><Pill status={x.pace.tone}>{x.pace.label}</Pill></td>
              <td className={tableStyles.num}>{x.forecast === null ? "—" : k(x.forecast)}</td>
              <td><ChannelKpis chips={x.kpis} /></td>
            </tr>
          ))}
      </Fragment>
    );
  };

  return (
    <>
      <ButtonTabs
        label="Pace status"
        items={TABS.map((t) => ({
          label: <>{t.dot && <StatusDot status={t.dot} />}{t.label} <TabCount>{counts[t.id]}</TabCount></>,
          current: tab === t.id,
          onSelect: () => setTab(t.id),
        }))}
        end={
          <>
            <Button variant={kpiOnly ? "secondary" : "ghost"} size="sm" icon={<Target size={14} />} aria-pressed={kpiOnly} title={kpiOnly ? "Show every client again" : "Show only clients with a KPI alert"} onClick={() => setKpiOnly(!kpiOnly)}>
              {kpiAlerting} KPI alert{kpiAlerting === 1 ? "" : "s"}
            </Button>
            {waiting > 0 && (
              <Link href="/budget-changes" className={styles.waitingLink}>
                <Inbox size={14} aria-hidden="true" />
                {waiting} budget change{waiting === 1 ? "" : "s"} waiting <ArrowRight size={14} aria-hidden="true" />
              </Link>
            )}
          </>
        }
      />
      <Toolbar
        className={styles.filters}
        start={
          <>
            <Select aria-label="Account manager" value={am} onChange={(e) => setAm(e.target.value)} className={styles.select}>
              <option value="">All account managers</option>
              {ams.map((a) => <option key={a} value={a}>{a}</option>)}
            </Select>
            <Select aria-label="Channel" value={ch} onChange={(e) => setCh(e.target.value)} className={styles.select}>
              <option value="">All channels</option>
              {channels.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </Select>
          </>
        }
        end={<SearchField placeholder="Search clients" aria-label="Search clients" value={q} onChange={(e) => setQ(e.target.value)} />}
      />
      <Card padded={false} className={styles.boardCard}>
        <Toolbar
          inset
          start={<Count>{shown.length} client{shown.length === 1 ? "" : "s"}</Count>}
          end={
            <>
              {!am && <Segmented label="Group by" items={[{ label: "Account manager", current: group === "am", onSelect: () => setGroup("am") }, { label: "None", current: group === "none", onSelect: () => setGroup("none") }]} />}
              <Button variant="ghost" size="sm" icon={<ChevronsUpDown size={14} />} onClick={() => setAll(true)}>Expand all</Button>
              <Button variant="ghost" size="sm" icon={<ChevronsDownUp size={14} />} onClick={() => setAll(false)}>Collapse all</Button>
            </>
          }
        />
        {shown.length === 0 ? (
          <EmptyState
            icon={<SearchX size={22} />}
            title={kpiOnly && tab === "all" ? "No clients with a KPI alert. Nice." : tab === "all" ? "No clients match these filters" : `${EMPTY[tab]}${am ? ` for ${first(am)}` : ""}${ch ? ` on ${channels.find(([v]) => v === ch)?.[1] ?? "this channel"}` : ""}.${tab === "critical" ? " Nice." : ""}`}
          >
            <Button variant="ghost" size="sm" onClick={() => { setAm(""); setCh(""); setQ(""); setTab("all"); setKpiOnly(false); }}>Clear filters</Button>
          </EmptyState>
        ) : (
          <Table className={styles.board}>
            <thead>
              <tr>
                <th className={styles.tw} aria-label="Open" />
                <th>Client / channel</th>
                <th className={tableStyles.num}>
                  <SortHeader dir={dirOf("spent")} onSort={() => sortBy("spent")}>Spent / budget</SortHeader>
                </th>
                <th>
                  <span className={styles.paceHead}>
                    <SortHeader dir={dirOf("pace")} onSort={() => sortBy("pace")} title="Worst first">Pace</SortHeader>
                    <PaceLegend t={thresholds} />
                  </span>
                </th>
                <th className={tableStyles.num}><SortHeader dir={dirOf("forecast")} onSort={() => sortBy("forecast")}>Forecast</SortHeader></th>
                <th>KPIs</th>
              </tr>
            </thead>
            {groups.map((g) => (
              <tbody key={g.a ?? "all"}>
                {g.a !== null && (
                  <tr className={styles.groupRow}>
                    <td colSpan={6}>
                      <span className={styles.groupHead}>
                        <Avatar name={g.a || "No AM"} size={24} />
                        <strong>{g.a || "No AM"}</strong>
                        <span className={styles.of}>
                          {g.xs.length} client{g.xs.length === 1 ? "" : "s"} · {g.xs.filter((c) => tabOfClient(c) === "critical").length} critical · {g.xs.filter((c) => tabOfClient(c) === "over").length} over · {g.xs.filter((c) => tabOfClient(c) === "under").length} under
                        </span>
                      </span>
                    </td>
                  </tr>
                )}
                {g.xs.map(row)}
              </tbody>
            ))}
          </Table>
        )}
      </Card>
    </>
  );
}
