import Link from "next/link";
import { ArrowRight, Trophy } from "lucide-react";
import { Card, ChannelIcon, Collapsible, Count, EmptyState, FilterForm, PageHeader, Select, SubText, Table, Tag, Toolbar, buttonClass } from "@/components/ui";
import { CHANNEL_ICON } from "@/components/channel-icon-map";
import { defaultWho, isMineAlert } from "@/lib/alerts";
import { CHANNEL_LABELS, type Channel } from "@/lib/clients";
import { formatKpi, KPIS } from "@/lib/kpis";
import { levelName, peerText, type Level } from "@/lib/winners";
import { pageUserWith } from "@/server/page-access";
import { supabaseDeps } from "@/server/supabase-deps";
import { winnersScan, type NotScanned, type WinnerItem } from "@/server/winners";
import styles from "./winners.module.css";

type Params = { who?: string; ch?: string; level?: string };

const LEVELS: { key: Level; label: string }[] = [
  { key: "campaign", label: "Campaigns" },
  { key: "ad_group", label: "Ad sets / ad groups" },
  { key: "ad", label: "Ads" },
];
const day = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });
const count = (n: number) => n.toLocaleString("en-AU", { maximumFractionDigits: 1 });
const money = (n: number) => `$${n.toLocaleString("en-AU", { maximumFractionDigits: 0 })}`;
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

const WHY: Record<NotScanned["why"], string> = {
  no_main_kpi: "no main KPI set",
  kpi_not_comparable: "main KPI is a total, not a rate",
  figures_not_in: "waiting for Sunday's figures",
};

/** One winner (or almost winner): who, what, its result against its peers, and by how much. */
function Row({ w, near }: { w: WinnerItem; near?: boolean }) {
  const href = `/clients/${w.clientId}?tab=campaigns&ch=${w.channel}`;
  // Straight to it on the Campaigns tab: unfolded, outlined and scrolled into view.
  const show = `${href}&focus=${encodeURIComponent(`${w.level}:${w.accountId}:${w.entityId}`)}#focus`;
  const what = levelName(w.channel, w.level).toLowerCase();
  return (
    <tr>
      <td className={styles.client}>
        <Link href={href}>{w.clientName}</Link>
        <span className={styles.channel}>
          <ChannelIcon channel={CHANNEL_ICON[w.channel]} size={16} label={CHANNEL_LABELS[w.channel]} />
          {CHANNEL_LABELS[w.channel]}
          <SubText>{w.am ?? "Unassigned"}</SubText>
        </span>
      </td>
      <td>
        <span className={styles.name}>
          <Trophy size={16} className={near ? styles.nearMark : styles.mark} aria-hidden="true" />
          <Link href={show} className={styles.nameLink}>
            <strong>{w.name}</strong>
          </Link>
          <Tag>{levelName(w.channel, w.level)}</Tag>
        </span>
        {w.path.length > 0 && <SubText className={styles.path}>{w.path.join(" › ")}</SubText>}
      </td>
      <td>
        <strong className={styles.figure}>
          {KPIS[w.kpi].name} {formatKpi(w.kpi, w.value)}
        </strong>
        <SubText className={styles.path}>
          vs {formatKpi(w.kpi, w.peerValue)}, {peerText(w, w.channel)}
        </SubText>
      </td>
      <td className={styles.uplift}>
        <strong>+{Math.round(w.uplift * 100)}%</strong>
        <SubText>
          {near
            ? `${count(w.conversions)} conv, ${money(w.spend)}; needs ${w.min.conversions} conv or ${money(w.min.spend)}`
            : `${count(w.conversions)} conv`}
        </SubText>
      </td>
      <td className={styles.action}>
        <Link href={show} className={buttonClass("secondary", "sm")} aria-label={`Show ${w.name} on ${w.clientName}'s Campaigns tab`}>
          Show {what}
          <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </td>
    </tr>
  );
}

function List({ items, near }: { items: WinnerItem[]; near?: boolean }) {
  return (
    <Table className={styles.table}>
      <thead>
        <tr>
          <th>Client</th>
          <th>{near ? "Almost winner" : "Winner"}</th>
          <th>Result</th>
          <th className={styles.uplift}>Uplift</th>
          <th className={styles.action}><span className="sr-only">Go to it</span></th>
        </tr>
      </thead>
      <tbody>
        {items.map((w) => (
          <Row key={`${w.dealId}:${w.accountId}:${w.level}:${w.entityId}`} w={w} near={near} />
        ))}
      </tbody>
    </Table>
  );
}

/**
 * Winners (F-19), laid out as the prototype's: the scan's week and rules in the header, then
 * how many winners across how many clients with the channel, level and account manager
 * filters, one row per winner (client, channel and AM; the winner and where it sits; its
 * result against what it was compared with; the uplift and its conversions), and the almost
 * winners folded underneath. Rebuilt each Monday; no history.
 */
export default async function WinnersPage({ searchParams }: { searchParams: Promise<Params> }) {
  const user = await pageUserWith("board.view");
  const p = await searchParams;
  const deps = await supabaseDeps();
  const scan = await winnersScan(deps);
  const who = p.who?.trim() ? p.who.trim() : defaultWho(user);
  const keep = (w: WinnerItem) =>
    (who === "all" || (who === "mine" ? isMineAlert({ accountManager: w.am, escalatedAt: null }, user) : w.am === who)) &&
    (!p.ch || w.channel === p.ch) &&
    (!p.level || w.level === p.level);
  const list = scan.winners.filter(keep);
  const near = scan.near.filter(keep);
  const clients = new Set(list.map((w) => w.clientId)).size;
  const all = [...scan.winners, ...scan.near];
  const ams = [...new Set(all.map((w) => w.am).filter((a): a is string => !!a))].sort();
  const channels = [...new Set(all.map((w) => w.channel))] as Channel[];
  const filtered = who !== defaultWho(user) || !!p.ch || !!p.level;
  const noKpi = scan.notScanned.filter((n) => n.why === "no_main_kpi").length;
  const other = scan.notScanned.filter((n) => n.why !== "no_main_kpi");

  return (
    <>
      <PageHeader
        title="Winners"
        description={`Monday ${day(scan.scanDate)} scan, ${day(scan.from)} to ${day(scan.to)}. Items beating their peers by more than ${Math.round(scan.rules.uplift * 100)}% on the client's main KPI. Brand campaigns left out.`}
      />
      <FilterForm action="/winners">
        <Toolbar
          className={styles.toolbar}
          start={
            <Count>
              <strong>{plural(list.length, "winner")}</strong> across {plural(clients, "client")}
            </Count>
          }
          end={
            <>
              <Select name="ch" defaultValue={p.ch ?? ""} aria-label="Channel" className={styles.select}>
                <option value="">All channels</option>
                {channels.map((c) => <option key={c} value={c}>{CHANNEL_LABELS[c]}</option>)}
              </Select>
              <Select name="level" defaultValue={p.level ?? ""} aria-label="Level" className={styles.select}>
                <option value="">All levels</option>
                {LEVELS.map((l) => <option key={l.key} value={l.key}>{l.label}</option>)}
              </Select>
              <Select name="who" defaultValue={who} aria-label="Account manager" className={styles.select}>
                <option value="mine">My clients</option>
                <option value="all">All account managers</option>
                {ams.map((a) => <option key={a} value={a}>{a}</option>)}
              </Select>
            </>
          }
        />
      </FilterForm>
      <Card padded={false}>
        {list.length === 0 ? (
          <EmptyState
            icon={<Trophy size={22} />}
            title={who === "mine" ? "No winners for your clients this week" : filtered ? "No winners match" : "No winners this week"}
            action={filtered ? <Link href={`/winners?who=all`} className={buttonClass("secondary", "sm")}>See all winners</Link> : undefined}
          >
            Monday&apos;s scan looks at the last 14 days. Nothing is flagged without enough conversions or spend, so a quiet week shows nothing rather than a guess.
          </EmptyState>
        ) : (
          <List items={list} />
        )}
      </Card>
      {near.length > 0 && (
        <Collapsible title={plural(near.length, "almost winner")} description="Beating their peers, but not enough conversions or spend yet to be sure.">
          <List items={near} near />
        </Collapsible>
      )}
      {scan.notScanned.length > 0 && (
        <p className={styles.note}>
          Not scanned:{" "}
          {noKpi > 0 && (
            <>
              {plural(noKpi, "channel")} with no main KPI (set one on <Link href="/kpi-targets">KPI targets</Link>)
              {other.length > 0 ? "; " : "."}
            </>
          )}
          {other.length > 0 && <>{other.map((n) => `${n.clientName} ${CHANNEL_LABELS[n.channel]} (${WHY[n.why]})`).join(", ")}.</>}
        </p>
      )}
    </>
  );
}
