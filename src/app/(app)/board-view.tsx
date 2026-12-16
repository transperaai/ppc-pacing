"use client";
import { Fragment, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronsDownUp, ChevronsUpDown, Inbox, SearchX, Target } from "lucide-react";
import {
  Avatar,
  Button,
  ButtonTabs,
  Card,
  ChannelIcon,
  Count,
  EmptyState,
  Pending,
  Pill,
  SearchField,
  Segmented,
  Select,
  SortHeader,
  Table,
  TabCount,
  tableStyles,
  Tag,
  Toolbar,
  Twisty,
  type Channel as IconChannel,
  type Status,
} from "@/components/ui";
import styles from "./board.module.css";

export type BoardFeed = { label: string; tone: Status; outOfDate: boolean };
export type BoardChannel = { id: string; channel: string; icon: IconChannel; label: string; note: string | null; spent: number | null; budget: number; feed: BoardFeed };
export type BoardClient = { id: string; name: string; am: string | null; channels: BoardChannel[]; needsSetup: string[] };

const money = (n: number | null) => (n === null ? "—" : `$${n.toLocaleString("en-AU", { maximumFractionDigits: 0 })}`);
const k = (n: number) => (n >= 1000 ? `$${(n / 1000).toLocaleString("en-AU", { maximumFractionDigits: 1 })}k` : money(n));
const first = (name: string | null) => (name ?? "No AM").split(" ")[0];

/* Which ticket brings each figure the prototype shows that the build can't work out yet. */
const SOON = {
  pace: "Pace comes with ticket #9 (pacing engine)",
  status: "Pace status tabs come with ticket #9 (pacing engine)",
  forecast: "Forecast comes with ticket #9 (pacing engine)",
  kpis: "KPIs come with ticket #17 (KPI alerts and targets)",
  kpiAlerts: "KPI alerts come with ticket #17",
  waiting: "Budget changes waiting come with ticket #14",
};

/** A feed that isn't up to date says so in the Pace column, as the prototype's "No data" does. */
const feedNotOk = (f: BoardFeed) => f.label !== "Up to date";

function sumSpent(chs: BoardChannel[]) {
  return chs.some((c) => c.spent !== null) ? Math.round(chs.reduce((t, c) => t + (c.spent ?? 0) * 100, 0)) / 100 : null;
}

/**
 * The prototype's pacing board, below the page header: status tabs with the KPI and
 * budget-change shortcuts, the AM / channel / search filters, then one row per client that
 * opens to show its channels. Rows start closed. Pace, forecast and KPIs aren't worked out
 * yet, so their columns hold a dashed placeholder naming the ticket that brings them.
 */
export function BoardView({ clients }: { clients: BoardClient[] }) {
  const router = useRouter();
  const [am, setAm] = useState("");
  const [ch, setCh] = useState("");
  const [q, setQ] = useState("");
  const [group, setGroup] = useState<"am" | "none">("none");
  const [sort, setSort] = useState<"asc" | "desc" | null>(null);
  const [open, setOpen] = useState<Record<string, boolean>>({});

  const ams = useMemo(() => [...new Set(clients.map((c) => c.am).filter((a): a is string => !!a))].sort(), [clients]);
  const channels = useMemo(() => {
    const seen = new Map<string, string>();
    clients.forEach((c) => c.channels.forEach((x) => seen.set(x.channel, x.label)));
    return [...seen].sort((a, b) => a[1].localeCompare(b[1]));
  }, [clients]);

  const linesOf = (c: BoardClient) => (ch ? c.channels.filter((x) => x.channel === ch) : c.channels);
  const shown = clients
    .filter((c) => (!am || c.am === am) && (!ch || c.channels.some((x) => x.channel === ch)) && (!q || c.name.toLowerCase().includes(q.trim().toLowerCase())))
    .sort((a, b) => (sort ? ((sumSpent(linesOf(a)) ?? 0) - (sumSpent(linesOf(b)) ?? 0)) * (sort === "asc" ? 1 : -1) : 0));
  const grouped = group === "am" && !am;
  const groups = grouped ? ams.concat(shown.some((c) => !c.am) ? [""] : []).map((a) => ({ a, xs: shown.filter((c) => (c.am ?? "") === a) })).filter((g) => g.xs.length) : [{ a: null as string | null, xs: shown }];
  const setAll = (v: boolean) => setOpen(Object.fromEntries(shown.map((c) => [c.id, v])));

  const row = (c: BoardClient) => {
    const isOpen = !!open[c.id];
    const ls = linesOf(c);
    const spent = sumSpent(ls);
    const budget = ls.reduce((t, x) => t + x.budget, 0);
    const bad = ls.find((x) => x.feed.outOfDate) ?? ls.find((x) => feedNotOk(x.feed));
    const go = () => router.push(`/clients/${c.id}`);
    return (
      <Fragment key={c.id}>
        <tr className={styles.clientRow} onClick={go} data-open={isOpen || undefined}>
          <td className={styles.tw} onClick={(e) => e.stopPropagation()}>
            <Twisty open={isOpen} label={c.name} onToggle={() => setOpen((o) => ({ ...o, [c.id]: !isOpen }))} />
          </td>
          <td>
            <Link href={`/clients/${c.id}`} className={styles.name} onClick={(e) => e.stopPropagation()}>{c.name}</Link>
            {!grouped && !am && <span className={styles.of}> · {first(c.am)}</span>}
            <span className={styles.meta}>
              <span className={styles.marks}>
                {ls.map((x) => <ChannelIcon key={x.id} channel={x.icon} size={16} label={`${x.label} · ${x.feed.label}`} />)}
              </span>
              {c.needsSetup.map((n) => (
                <Tag key={n} tone="warn" title="Performance Channel is empty or Other in HubSpot, so this deal isn't paced.">Needs setup: {n}</Tag>
              ))}
            </span>
          </td>
          <td className={tableStyles.num}>{money(spent)} <span className={styles.of}>/ {k(budget)}</span></td>
          <td>{bad ? <Pill status={bad.feed.tone}>{bad.feed.label} · {bad.label}</Pill> : <Pending title={SOON.pace}>Pace</Pending>}</td>
          <td className={tableStyles.num}><Pending title={SOON.forecast}>Forecast</Pending></td>
          <td><Pending title={SOON.kpis}>KPIs</Pending></td>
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
              <td>{feedNotOk(x.feed) ? <Pill status={x.feed.tone}>{x.feed.label}</Pill> : <Pending title={SOON.pace}>Pace</Pending>}</td>
              <td className={tableStyles.num}><Pending title={SOON.forecast}>Forecast</Pending></td>
              <td><Pending title={SOON.kpis}>KPIs</Pending></td>
            </tr>
          ))}
      </Fragment>
    );
  };

  return (
    <>
      <ButtonTabs
        label="Pace status"
        items={[
          { label: <>All <TabCount>{shown.length}</TabCount></>, current: true },
          ...["Critical", "Over", "Under", "On track"].map((l) => ({ label: <>{l} <TabCount>–</TabCount></>, current: false, disabled: true, title: SOON.status })),
        ]}
        end={
          <>
            <Pending title={SOON.kpiAlerts}><Target size={14} aria-hidden="true" />KPI alerts</Pending>
            <Pending title={SOON.waiting}><Inbox size={14} aria-hidden="true" />Budget changes waiting</Pending>
          </>
        }
      />
      <Toolbar
        className={styles.filters}
        start={
          <>
            <Segmented label="Account manager" items={[{ label: "All", current: !am, onSelect: () => setAm("") }, ...ams.map((a) => ({ label: first(a), current: am === a, onSelect: () => setAm(a) }))]} />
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
          <EmptyState icon={<SearchX size={22} />} title="No clients match these filters">
            <Button variant="ghost" size="sm" onClick={() => { setAm(""); setCh(""); setQ(""); }}>Clear filters</Button>
          </EmptyState>
        ) : (
          <Table className={styles.board}>
            <thead>
              <tr>
                <th className={styles.tw} aria-label="Open" />
                <th>Client / channel</th>
                <th className={tableStyles.num}>
                  <SortHeader dir={sort ?? undefined} onSort={() => setSort(sort === "desc" ? "asc" : "desc")}>Spent / budget</SortHeader>
                </th>
                <th><SortHeader disabled title={SOON.pace}>Pace</SortHeader></th>
                <th className={tableStyles.num}><SortHeader disabled title={SOON.forecast}>Forecast</SortHeader></th>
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
                        <span className={styles.of}>{g.xs.length} client{g.xs.length === 1 ? "" : "s"}</span>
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
