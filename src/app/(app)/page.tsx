import Link from "next/link";
import { Gauge, LayoutGrid, Wallet } from "lucide-react";
import { Card, EmptyState, Notice, PageHeader, Segmented } from "@/components/ui";
import { BoardView, type BoardClient } from "./board-view";
import { globalThresholds, pacingWorld } from "@/server/pacing";
import { kpiWorld } from "@/server/kpis";
import { chipsOf } from "@/lib/kpi-view";
import { kpisOn } from "@/lib/kpis";
import { clientPace } from "@/lib/pacing-view";
import { paceRank } from "./board-rank";
import { CHANNEL_ICON as ICON } from "@/components/channel-icon-map";
import { CHANNEL_LABELS, PPC_STATUS_LABELS } from "@/lib/clients";
import { NoDataModal } from "./no-data-modal";
import { alertLevel, noticeTone, worstTone } from "@/lib/alert-level";
import { pageUserWith } from "@/server/page-access";
import { flightTag, flightTip, runningOn } from "@/lib/flights";
import { supabaseDeps } from "@/server/supabase-deps";

const longDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-AU", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
/** "6:04 am", Melbourne time. */
const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Australia/Melbourne" }).replace(/\s?([ap])\.?m\.?$/i, " $1m").toLowerCase();
const shortDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

/**
 * The pacing board, laid out as the prototype's: the day as the title and how fresh the
 * data is, the Pacing / Budgets switch, then the board itself (see BoardView). Pace and
 * forecast come from the pacing engine (ticket #9); KPIs and KPI alerts from ticket #17.
 * Only the current world shows: the seeded clients in test mode, the real ones otherwise.
 */
export default async function BoardPage() {
  await pageUserWith("board.view");
  const deps = await supabaseDeps();
  const [allClients, testMode, alerts, world, thresholds, held, failed] = await Promise.all([
    deps.clients.list(),
    deps.testMode(),
    deps.alerts.list({ status: "open" }),
    pacingWorld(deps),
    globalThresholds(deps),
    deps.budgetEdits.held({ status: "waiting" }),
    deps.budgetEdits.list({ statuses: ["failed"] }),
  ]);
  // Ticket #14: what waits on Budget changes (big HubSpot changes and HubSpot writes that failed).
  const waitingCount = held.length + failed.length;
  const dealsById = new Map(world.clients.flatMap((x) => x.liveLines.map((d) => [d.id, d] as const)));
  const kw = await kpiWorld(deps, { world });
  const noData = alerts.filter((a): a is typeof a & { clientId: string } => a.type === "no_data" && a.clientId !== null);
  const day = world.today;
  // One line for every No data alert: amber on its first day, red once escalated (alert colours, 17 Dec).
  const now = deps.now();
  const escalated = noData.filter((a) => alertLevel(a, now).escalated).length;
  const noDataTone = noticeTone(worstTone(noData, now));

  const rows: BoardClient[] = world.clients.map(({ client: c, channels, liveLines: allDeals }) => {
    const ck = kw.clients.find((x) => x.client.id === c.id);
    const anyKpis = !!ck && channels.some(({ deal }) => kpisOn(ck.setup, deal.channel!).length > 0);
    const paced = [...channels].sort((a, b) => (b.deal.monthlyBudget ?? 0) - (a.deal.monthlyBudget ?? 0));
    const running = runningOn(world.extras.filter((x) => channels.some((ch) => ch.deal.id === x.dealId)), day);
    return {
      flight: running.length ? { tag: flightTag(running)!, tip: flightTip(running) } : null,
      id: c.id,
      name: c.name,
      am: c.accountManager ?? null,
      kpis: {
        state: !anyKpis ? "none" : ck!.alerts.length ? "alerts" : "ok",
        tone: worstTone(ck?.alerts ?? [], now),
        alerts: (ck?.alerts ?? []).map((a) => `${a.ref} · ${a.title.replace(/^KPI alert: /, "")}`),
      },
      needsSetup: allDeals.filter((d) => !d.channel).map((d) => d.dealName.replace(`${c.name} - `, "")),
      waiting: (() => {
        const mine = held.filter((h) => h.clientId === c.id);
        if (!mine.length) return null;
        const names = mine.map((h) => {
          const ch = h.dealId ? dealsById.get(h.dealId)?.channel : null;
          return h.dealId ? (ch ? CHANNEL_LABELS[ch] : "Channel") : "Monthly budget";
        });
        return `HubSpot change waiting: ${names.join(", ")}. Confirm it on Budget changes.`;
      })(),
      channels: paced.map(({ deal: d, pace: p }) => {
        const one = clientPace([{ channel: d.channel!, pace: p }]);
        return {
          id: d.id,
          channel: d.channel!,
          icon: ICON[d.channel!],
          label: CHANNEL_LABELS[d.channel!],
          note: d.ppcStatus !== "active" ? PPC_STATUS_LABELS[d.ppcStatus] : null,
          spent: p.pacing && (p.pacing.spent > 0 || p.kind !== "not_paced") ? p.pacing.spent : null,
          // Ticket #16: the plan's budget, normal plus Extras.
          budget: p.pacing && p.kind === "paced" ? p.pacing.budget : (d.monthlyBudget ?? 0),
          forecast: p.pacing && p.kind !== "not_paced" ? p.pacing.forecast : null,
          pace: { label: p.label, tone: p.tone, tab: one.tab, rank: paceRank(p), clientLabel: one.label },
          kpis: (() => {
            const ch = ck?.channels.find((x) => x.dealId === d.id);
            return ch && ch.readings.length ? chipsOf(ch.readings, (ck?.alerts ?? []).filter((a) => a.channel === d.channel).map((a) => a.type)) : null;
          })(),
        };
      }),
    };
  });

  return (
    <>
      <PageHeader
        eyebrow="Pacing board"
        title={world.loadedAt ? `${longDay(day)}, ${clock(world.loadedAt)}` : longDay(day)}
        description={world.dataTo ? `Data up to ${shortDay(world.dataTo)}` : "No ad data loaded yet"}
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
        tone={noDataTone}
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
        <Notice tone={noDataTone} role={noDataTone === "critical" ? "alert" : "status"}>
          <strong>
            {noData.length} open No data alert{noData.length === 1 ? "" : "s"}
            {escalated > 0 ? `, ${escalated} escalated` : ""}:
          </strong>{" "}
          {noData.slice(0, 3).map((a, i) => (
            <span key={a.ref}>
              {i > 0 ? ", " : ""}
              <Link href={`/clients/${a.clientId}`}>{a.title.replace(/^No data: /, "")}</Link> ({a.ref}, {a.accountManager ?? "no AM"})
            </span>
          ))}
          {noData.length > 3 ? ` and ${noData.length - 3} more` : ""}. Their figures are marked &quot;out of date&quot; until the data is back.
        </Notice>
      )}
      {rows.length === 0 ? (
        <Card>
          <EmptyState icon={<LayoutGrid size={22} />} title="No clients yet">
            {testMode ? "No seeded clients. Reset the seed on System health." : "They appear here once HubSpot is connected."}
          </EmptyState>
        </Card>
      ) : (
        <BoardView clients={rows} thresholds={thresholds} waiting={waitingCount} />
      )}
    </>
  );
}
