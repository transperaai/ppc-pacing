import Link from "next/link";
import { LayoutGrid } from "lucide-react";
import { agencyToday, clientView } from "@/lib/client-state";
import { Card, ChannelIcon, EmptyState, Notice, PageHeader, Pill, SubText, Table, tableStyles, Tag } from "@/components/ui";
import { CHANNEL_ICON as ICON } from "@/components/channel-icon-map";
import { CHANNEL_LABELS, PPC_STATUS_LABELS, SIZE_BAND_LABELS } from "@/lib/clients";
import { feedLabel } from "@/lib/windsor-load";
import { NoDataModal } from "./no-data-modal";
import { pageUserWith } from "@/server/page-access";
import { supabaseDeps } from "@/server/supabase-deps";
import styles from "./board.module.css";

const money = (n: number | null | undefined) => (n === null || n === undefined ? "—" : `$${n.toLocaleString("en-AU", { maximumFractionDigits: 0 })}`);

/**
 * The pacing board. For now it lists the clients with their channel deals, budgets and
 * AMs; pacing figures arrive with the pacing tickets. Only the current world shows:
 * the seeded clients in test mode, the real ones otherwise.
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

  return (
    <>
      <PageHeader
        title="Pacing board"
        description={
          clients.length === 0
            ? undefined
            : `${clients.length} clients · ${money(total)} a month in total.${testMode ? " Seeded pilot data, as on 15 Dec 2026." : ""} Pacing figures arrive in a later update.`
        }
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
        <Card padded={false}>
          <Table>
            <thead>
              <tr>
                <th>Client</th>
                <th>AM</th>
                <th>Channels (budget a month)</th>
                <th className={tableStyles.num}>Total a month</th>
              </tr>
            </thead>
            <tbody>
              {clients.map((c) => {
                const own = live.find((x) => x.c.id === c.id)!.v.liveLines;
                return (
                  <tr key={c.id} className={styles.row}>
                    <td>
                      <Link href={`/clients/${c.id}`} className={styles.name}>{c.name}</Link>
                      <SubText>{c.sizeBand ? SIZE_BAND_LABELS[c.sizeBand] : "No size band"}</SubText>
                    </td>
                    <td>{c.accountManager ?? <SubText>None</SubText>}</td>
                    <td>
                      <div className={styles.tags}>
                        {own
                          .filter((d) => d.channel)
                          .sort((a, b) => (b.monthlyBudget ?? 0) - (a.monthlyBudget ?? 0))
                          .map((d) => {
                            const feed = feeds.find((f) => f.clientId === c.id && f.channel === d.channel);
                            const label = feed ? feedLabel(feed, now) : null;
                            return (
                              <span key={d.id} className={styles.channel}>
                                <Tag title={d.dealName} icon={<ChannelIcon channel={ICON[d.channel!]} size={20} label={CHANNEL_LABELS[d.channel!]} />}>
                                  {CHANNEL_LABELS[d.channel!]} {money(d.monthlyBudget)}
                                  {d.ppcStatus !== "active" ? ` · ${PPC_STATUS_LABELS[d.ppcStatus]}` : ""}
                                </Tag>
                                {label && label.label !== "Up to date" && <Pill status={label.tone}>{label.label}</Pill>}
                              </span>
                            );
                          })}
                        {own
                          .filter((d) => !d.channel)
                          .map((d) => (
                            <Tag key={d.id} tone="warn" title="Performance Channel is empty or Other in HubSpot, so this deal isn't paced.">
                              Needs setup: {d.dealName.replace(`${c.name} - `, "")}
                            </Tag>
                          ))}
                      </div>
                    </td>
                    <td className={tableStyles.num}>{money(c.totalBudget)}</td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        </Card>
      )}
    </>
  );
}
