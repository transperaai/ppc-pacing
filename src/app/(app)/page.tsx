import Link from "next/link";
import { LayoutGrid } from "lucide-react";
import { agencyToday, clientView } from "@/lib/client-state";
import { Card, ChannelIcon, Count, EmptyState, LinkTabs, Notice, PageHeader, Pill, SubText, Table, TabCount, tableStyles, Tag, Toolbar } from "@/components/ui";
import { loadToday } from "@/server/windsor/daily-load";
import { CHANNEL_ICON as ICON } from "@/components/channel-icon-map";
import { CHANNEL_LABELS, PPC_STATUS_LABELS, SIZE_BAND_LABELS } from "@/lib/clients";
import { addDays, feedLabel } from "@/lib/windsor-load";
import { NoDataModal } from "./no-data-modal";
import { pageUserWith } from "@/server/page-access";
import { supabaseDeps } from "@/server/supabase-deps";
import styles from "./board.module.css";

const money = (n: number | null | undefined) => (n === null || n === undefined ? "—" : `$${n.toLocaleString("en-AU", { maximumFractionDigits: 0 })}`);

const k = (n: number) => (n >= 1000 ? `$${(n / 1000).toLocaleString("en-AU", { maximumFractionDigits: 1 })}k` : money(n));
const longDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-AU", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const shortDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

/**
 * The pacing board, laid out as the prototype's: the day as the title and how fresh the
 * data is, the status tabs, then one row per client with its channels under it, each with
 * spend so far against budget. Pace, forecast, KPIs and the filters arrive with ticket #9.
 * Only the current world shows: the seeded clients in test mode, the real ones otherwise.
 */
export default async function BoardPage() {
  await pageUserWith("board.view");
  const deps = await supabaseDeps();
  const [allClients, deals, testMode, feeds, alerts] = await Promise.all([
    deps.clients.list(),
    deps.deals.list(),
    deps.testMode(),
    deps.feeds.list(),
    deps.alerts.list({ status: "open" }),
  ]);
  const today = agencyToday();
  // Only live work: Ended and removed clients and channels are on Clients, under Not active (F-04).
  const live = allClients.map((c) => ({ c, v: clientView(c, deals, today) })).filter((x) => x.v.active);
  const clients = live.map((x) => x.c);
  const now = deps.now();
  const noData = alerts.filter((a) => a.type === "no_data");
  const total = clients.reduce((s, c) => s + (c.totalBudget ?? 0), 0);
  const day = await loadToday(deps);
  const monthStart = `${addDays(day, -1).slice(0, 8)}01`;
  const metrics = new Map(await Promise.all(clients.map(async (c) => [c.id, await deps.metrics.forClient(c.id, monthStart)] as const)));
  const spentOn = (clientId: string, dealId: string) => {
    const rows = (metrics.get(clientId) ?? []).filter((r) => r.dealId === dealId && r.level === "campaign");
    return rows.length ? Math.round(rows.reduce((t, r) => t + r.spend * 100, 0)) / 100 : null;
  };
  const dataTo = feeds.filter((f) => clients.some((c) => c.id === f.clientId)).map((f) => f.lastGoodDate).filter(Boolean).sort().at(-1) ?? null;

  return (
    <>
      <PageHeader
        eyebrow="Pacing board"
        title={longDay(day)}
        description={`${dataTo ? `Data up to ${shortDay(dataTo)}` : "No ad data loaded yet"} · ${clients.length} clients, ${money(total)} a month.${testMode ? " Seeded pilot data." : ""}`}
      />
      <NoDataModal
        alerts={noData.map((a) => ({
          ref: a.ref,
          clientId: a.clientId,
          clientName: allClients.find((c) => c.id === a.clientId)?.name ?? "client",
          label: a.title.replace(/^No data: /, ""),
          accountManager: a.accountManager,
          detail: a.detail,
        }))}
      />
      {noData.length > 0 && (
        <Notice tone="critical" role="alert">
          <strong>
            {noData.length} open No data alert{noData.length === 1 ? "" : "s"}:
          </strong>{" "}
          {noData.map((a, i) => (
            <span key={a.ref}>
              {i > 0 ? ", " : ""}
              <Link href={`/clients/${a.clientId}`}>{a.title.replace(/^No data: /, "")}</Link> ({a.ref}, {a.accountManager ?? "no AM"})
            </span>
          ))}
          . Their figures are marked &quot;out of date&quot; until the data is back.
        </Notice>
      )}
      {clients.length === 0 ? (
        <Card>
          <EmptyState icon={<LayoutGrid size={22} />} title="No clients yet">
            {testMode ? "No seeded clients. Reset the seed on System health." : "They appear here once HubSpot is connected."}
          </EmptyState>
        </Card>
      ) : (
        <>
          <LinkTabs label="Pacing status" tabs={[{ href: "/", label: <>All <TabCount>{clients.length}</TabCount></>, current: true }]} />
          <Card padded={false} className={styles.boardCard}>
            <Toolbar inset start={<Count>{clients.length} clients</Count>} />
            <Table>
              <thead>
                <tr>
                  <th>Client / channel</th>
                  <th className={tableStyles.num}>Spent / budget</th>
                  <th>Data</th>
                </tr>
              </thead>
              <tbody>
                {clients.flatMap((c) => {
                  const own = live.find((x) => x.c.id === c.id)!.v.liveLines;
                  const paced = own.filter((d) => d.channel).sort((a, b) => (b.monthlyBudget ?? 0) - (a.monthlyBudget ?? 0));
                  const spends = paced.map((d) => spentOn(c.id, d.id));
                  const spent = spends.some((x) => x !== null) ? spends.reduce<number>((t, x) => t + (x ?? 0), 0) : null;
                  const labels = paced.map((d) => feedLabel(feeds.find((f) => f.clientId === c.id && f.channel === d.channel), now));
                  const worst = labels.find((l) => l.outOfDate) ?? labels.find((l) => l.label === "Needs setup: currency") ?? labels.find((l) => l.label === "Up to date") ?? labels[0];
                  return [
                    <tr key={c.id} className={styles.clientRow}>
                      <td>
                        <Link href={`/clients/${c.id}`} className={styles.name}>{c.name}</Link>
                        <span className={styles.marks}>
                          {paced.map((d) => <ChannelIcon key={d.id} channel={ICON[d.channel!]} size={16} label={CHANNEL_LABELS[d.channel!]} />)}
                        </span>
                        <SubText>{c.accountManager ?? "No AM"} · {c.sizeBand ? SIZE_BAND_LABELS[c.sizeBand] : "No size band"}</SubText>
                      </td>
                      <td className={tableStyles.num}>{spent !== null ? money(spent) : "—"} <span className={styles.of}>/ {k(c.totalBudget ?? 0)}</span></td>
                      <td>
                        <span className={styles.tags}>
                          {worst && <Pill status={worst.tone}>{worst.label}</Pill>}
                          {own.filter((d) => !d.channel).map((d) => (
                            <Tag key={d.id} tone="warn" title="Performance Channel is empty or Other in HubSpot, so this deal isn't paced.">
                              Needs setup: {d.dealName.replace(`${c.name} - `, "")}
                            </Tag>
                          ))}
                        </span>
                      </td>
                    </tr>,
                    ...paced.map((d, i) => (
                      <tr key={d.id} className={styles.channelRow}>
                        <td>
                          <span className={styles.channel}>
                            <ChannelIcon channel={ICON[d.channel!]} size={20} label={CHANNEL_LABELS[d.channel!]} />
                            {CHANNEL_LABELS[d.channel!]}
                            {d.ppcStatus !== "active" && <span className={styles.of}>· {PPC_STATUS_LABELS[d.ppcStatus]}</span>}
                          </span>
                        </td>
                        <td className={tableStyles.num}>{spends[i] !== null ? money(spends[i]) : "—"} <span className={styles.of}>/ {k(d.monthlyBudget ?? 0)}</span></td>
                        <td><Pill status={labels[i].tone}>{labels[i].label}</Pill></td>
                      </tr>
                    )),
                  ];
                })}
              </tbody>
            </Table>
          </Card>
        </>
      )}
    </>
  );
}
