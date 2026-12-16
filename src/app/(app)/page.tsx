import Link from "next/link";
import { Gauge, LayoutGrid, Wallet } from "lucide-react";
import { agencyToday, clientView } from "@/lib/client-state";
import { Card, EmptyState, Notice, PageHeader, Segmented } from "@/components/ui";
import { BoardView, type BoardClient } from "./board-view";
import { loadToday } from "@/server/windsor/daily-load";
import { CHANNEL_ICON as ICON } from "@/components/channel-icon-map";
import { CHANNEL_LABELS, PPC_STATUS_LABELS } from "@/lib/clients";
import { addDays, feedLabel } from "@/lib/windsor-load";
import { NoDataModal } from "./no-data-modal";
import { pageUserWith } from "@/server/page-access";
import { supabaseDeps } from "@/server/supabase-deps";
import styles from "./board.module.css";

const longDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-AU", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const shortDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

/**
 * The pacing board, laid out as the prototype's: the day as the title and how fresh the
 * data is, the Pacing / Budgets switch, then the board itself (see BoardView). Pace,
 * forecast and KPIs are placeholders until tickets #9 and #17 work them out.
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
  const day = await loadToday(deps);
  const monthStart = `${addDays(day, -1).slice(0, 8)}01`;
  const metrics = new Map(await Promise.all(clients.map(async (c) => [c.id, await deps.metrics.forClient(c.id, monthStart)] as const)));
  const spentOn = (clientId: string, dealId: string) => {
    const rows = (metrics.get(clientId) ?? []).filter((r) => r.dealId === dealId && r.level === "campaign");
    return rows.length ? Math.round(rows.reduce((t, r) => t + r.spend * 100, 0)) / 100 : null;
  };
  const dataTo = feeds.filter((f) => clients.some((c) => c.id === f.clientId)).map((f) => f.lastGoodDate).filter(Boolean).sort().at(-1) ?? null;

  const rows: BoardClient[] = clients.map((c) => {
    const own = live.find((x) => x.c.id === c.id)!.v.liveLines;
    const paced = own.filter((d) => d.channel).sort((a, b) => (b.monthlyBudget ?? 0) - (a.monthlyBudget ?? 0));
    return {
      id: c.id,
      name: c.name,
      am: c.accountManager ?? null,
      needsSetup: own.filter((d) => !d.channel).map((d) => d.dealName.replace(`${c.name} - `, "")),
      channels: paced.map((d) => ({
        id: d.id,
        channel: d.channel!,
        icon: ICON[d.channel!],
        label: CHANNEL_LABELS[d.channel!],
        note: d.ppcStatus !== "active" ? PPC_STATUS_LABELS[d.ppcStatus] : null,
        spent: spentOn(c.id, d.id),
        budget: d.monthlyBudget ?? 0,
        feed: feedLabel(feeds.find((f) => f.clientId === c.id && f.channel === d.channel), now),
      })),
    };
  });

  return (
    <>
      <PageHeader
        eyebrow="Pacing board"
        title={longDay(day)}
        description={dataTo ? `Data up to ${shortDay(dataTo)}` : "No ad data loaded yet"}
        actions={
          <Segmented
            label="Board view"
            items={[
              { label: <><Gauge size={14} aria-hidden="true" />Pacing</>, current: true, href: "/" },
              { label: <><Wallet size={14} aria-hidden="true" />Budgets</>, current: false, disabled: true, title: "The Budgets view comes with ticket #13 (edit budget in the app)" },
            ]}
          />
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
        <BoardView clients={rows} />
      )}
    </>
  );
}
