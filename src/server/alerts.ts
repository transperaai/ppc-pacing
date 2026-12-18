import { ALERT_TYPES, CHANNEL_TYPES, ESCALATE_FROM_REMINDER, alertTypeName, channelAlerts, closeReason, type AlertType, type ChannelVerdict } from "@/lib/alerts";
import { agencyToday, isMuted, lineState } from "@/lib/client-state";
import { CHANNEL_LABELS, type Channel, type Client } from "@/lib/clients";
import { accountLabel, channelOfConnector, unmappedAccounts } from "@/lib/linking";
import { addDays, feedLabel } from "@/lib/windsor-load";
import type { ChannelFacts } from "@/lib/slack-messages";
import type { Alert, Deps } from "./deps";
import { pacingWorld } from "./pacing";
import { postAlertReminder, postImmediateAlert, routerClose } from "./windsor/no-data-alert";
import { runKpiAlerts } from "./kpis";

// The alerts engine's server side (ticket #10; F-15, F-04; AC-06, AC-18). Runs straight
// after the morning load's figures are stored, on the same figures the board shows:
//
// - Opens what each client channel should have (src/lib/alerts.ts). One alert per issue:
//   an alert already open or Known for the same client + channel + type is only updated
//   with the latest figures, never opened twice.
// - Closes, with the reason, any engine alert whose issue has cleared on this load. Known
//   alerts close the same way. A channel with out-of-date figures keeps its alerts.
// - Unmapped Windsor accounts get one alert each until linked or ignored.
// - New immediate alerts are posted to Slack once, tagging the AM (ticket #12 adds the
//   9:00 summary, the AM threads and the morning repeats).
// - Known never silences an alert for good: once its "remind me again" day comes, an alert
//   that is still there goes back to Open and the AM is reminded in Slack; from the 2nd
//   reminder the escalation contacts are tagged too (Austin's QA of PR 44).

export type AlertsRun = { opened: Alert[]; updated: Alert[]; closed: Alert[]; reminded: Alert[] };

const key = (clientId: string | null, channel: string | null) => `${clientId ?? ""}|${channel ?? ""}`;

export async function runAlerts(deps: Deps, o: { runId: number | null; actorId: string | null }): Promise<AlertsRun> {
  const world = await pacingWorld(deps);
  const now = deps.now();
  const agency = agencyToday(now);
  const [spendRows, active, deals, windsorAccounts, links] = await Promise.all([
    deps.metrics.dailySpend(addDays(world.today, -6)),
    deps.alerts.list({ status: ["open", "known"] }),
    deps.deals.list(),
    deps.windsorAccounts.list(),
    deps.linkedAccounts.list(),
  ]);
  const out: AlertsRun = { opened: [], updated: [], closed: [], reminded: [] };
  const clients = new Map<string, Client>(world.clients.map((c) => [c.client.id, c.client]));
  // The linked ad account for a client channel, for the "Open in <platform>" link (issue 61).
  const accountFor = (clientId: string, channel: string | null) => {
    const deal = deals.find((d) => d.clientId === clientId && d.channel === channel);
    return (deal && links.find((l) => l.dealId === deal.id)?.accountId) ?? null;
  };
  // Each channel's figures, for the alerts' spend lines and the reminders.
  const facts = new Map<string, ChannelFacts>();

  const raise = async (
    w: { type: AlertType; title: string; detail: string },
    at: { client: Client | null; channel: string | null; accountId?: string | null; facts?: ChannelFacts | null; paused?: boolean; spentDayBefore?: number | null },
  ) => {
    const t = ALERT_TYPES[w.type];
    const { alert, created } = await deps.alerts.open({
      type: w.type,
      prefix: t.prefix,
      clientId: at.client?.id ?? null,
      channel: at.channel,
      accountId: at.accountId ?? null,
      accountManager: at.client?.accountManager ?? null,
      title: w.title,
      detail: w.detail,
      route: t.route,
      severity: t.severity,
      runId: o.runId,
    });
    (created ? out.opened : out.updated).push(alert);
    if (created && t.route === "immediate" && at.client) {
      await postImmediateAlert(deps, {
        alert,
        client: at.client,
        typeName: t.name,
        actorId: o.actorId,
        facts: at.facts ?? null,
        accountId: accountFor(at.client.id, at.channel),
        paused: at.paused ?? false,
        spentDayBefore: at.spentDayBefore ?? null,
      });
    }
  };
  const close = async (a: Alert, reason: string) => {
    const done = await deps.alerts.closeById(a.id, { reason, by: null });
    if (done) {
      out.closed.push(done);
      await routerClose(deps, done, o.actorId);
    }
  };

  // Each live client channel, judged on this load's figures.
  const verdicts = new Map<string, { verdict: ChannelVerdict; dataTo: string | null }>();
  for (const { client, channels } of world.clients) {
    for (const { deal, pace } of channels) {
      const channel = deal.channel as Channel;
      const feed = world.feeds.find((f) => f.clientId === client.id && f.channel === channel);
      const spend: Record<string, number> = {};
      for (const r of spendRows) if (r.clientId === client.id && r.channel === channel && r.date < world.today) spend[r.date] = r.spend;
      const st = lineState(client, deal, { today: agency });
      const dataTo = feed?.lastGoodDate ?? null;
      const verdict: ChannelVerdict = feed
        ? channelAlerts({
            channel,
            budget: deal.monthlyBudget ?? null,
            pace,
            spend,
            dataTo,
            stale: feedLabel(feed, now).outOfDate,
            paused: st.status === "paused",
            muted: isMuted(client, agency),
          })
        : // No figures yet (waiting for data): nothing to judge, but nothing to keep open either.
          { judged: true, wanted: [], situation: `${CHANNEL_LABELS[channel]} has no figures yet` };
      verdicts.set(key(client.id, channel), { verdict, dataTo });
      const p = pace.pacing;
      const f: ChannelFacts = {
        spentYesterday: dataTo ? (spend[dataTo] ?? 0) : null,
        dataTo,
        spent: p?.spent ?? null,
        expected: p?.expected ?? null,
        budget: p?.budget ?? deal.monthlyBudget ?? null,
        forecast: p?.forecast ?? null,
        variance: p?.variance ?? null,
        criticalBecause: p?.criticalBecause ?? null,
      };
      facts.set(key(client.id, channel), f);
      const spentDayBefore = dataTo ? (spend[addDays(dataTo, -1)] ?? 0) : null;
      if (verdict.judged) for (const w of verdict.wanted) await raise(w, { client, channel, facts: f, paused: st.status === "paused", spentDayBefore });
    }
  }

  // Close what no longer applies.
  const wantedNow = new Set([...out.opened, ...out.updated].map((a) => a.id));
  for (const a of active) {
    if (wantedNow.has(a.id) || a.type === "unmapped") continue;
    const v = verdicts.get(key(a.clientId, a.channel));
    if (!v) {
      // The client or channel isn't live any more (Ended, removed in HubSpot, or the deal lost its channel).
      const deal = deals.find((d) => d.clientId === a.clientId && d.channel === a.channel);
      if (a.clientId && !clients.has(a.clientId)) await close(a, "Closed: the client isn't active any more.");
      else if (!deal || deal.ppcStatus === "ended" || deal.removedInHubspotAt) await close(a, "Closed: the channel isn't paced any more.");
      continue;
    }
    if (!v.verdict.judged) continue; // figures out of date: leave it
    const situation = v.verdict.situation;
    if (CHANNEL_TYPES.includes(a.type as AlertType)) await close(a, closeReason(v.dataTo, situation));
    else if (a.type === "budget_missing") {
      // Raised on day 1 by the month rollover (ticket #16); it clears once the channel has a budget.
      const deal = deals.find((d) => d.clientId === a.clientId && d.channel === a.channel);
      if ((deal?.monthlyBudget ?? 0) > 0) await close(a, closeReason(v.dataTo, `${CHANNEL_LABELS[a.channel as Channel] ?? "the channel"} has a budget of $${deal!.monthlyBudget!.toLocaleString("en-AU")}`));
      else if (situation.includes("muted") || situation.includes("Paused")) await close(a, closeReason(v.dataTo, situation));
    } else if (a.type === "no_data" && (situation.includes("muted") || situation.includes("Paused"))) {
      // The load raises No data; a Paused channel or muted client stays quiet (AC-18).
      await close(a, closeReason(v.dataTo, situation));
    }
  }

  // Unmapped Windsor accounts: one alert each, in the 9:00 summary until linked or ignored.
  const unmapped = unmappedAccounts(windsorAccounts, links, now);
  for (const acc of unmapped) {
    const ch = channelOfConnector(acc.connector);
    await raise(
      {
        type: "unmapped",
        title: `Unmapped account: ${acc.accountName}`,
        detail: `Windsor lists "${acc.accountName}" (${accountLabel(acc)}) but no channel deal is linked to it, so its spend isn't paced. Link it or ignore it on Clients & accounts.`,
      },
      { client: null, channel: ch, accountId: acc.accountId },
    );
  }
  const stillUnmapped = new Set(unmapped.map((a) => a.accountId));
  for (const a of active) {
    if (a.type !== "unmapped" || (a.accountId && stillUnmapped.has(a.accountId))) continue;
    const linked = links.some((l) => l.accountId === a.accountId);
    await close(a, linked ? "Cleared: the account is linked to a channel deal." : "Cleared: the account is ignored or no longer in Windsor.");
  }

  // Known alerts whose "remind me again" day has come and that are still there.
  const closedNow = new Set(out.closed.map((a) => a.id));
  for (const a of active) {
    if (a.status !== "known" || closedNow.has(a.id) || !a.remindOn || a.remindOn > agency) continue;
    const escalate = a.reminders + 1 >= ESCALATE_FROM_REMINDER;
    const back = await deps.alerts.remind(a.id, { escalated: escalate });
    if (!back) continue;
    out.reminded.push(back);
    await postAlertReminder(deps, {
      alert: back,
      client: (a.clientId && clients.get(a.clientId)) || null,
      typeName: alertTypeName(a.type),
      escalate,
      actorId: o.actorId,
      facts: facts.get(key(a.clientId, a.channel)) ?? null,
      accountId: a.clientId ? accountFor(a.clientId, a.channel) : null,
    });
  }

  // Ticket #17: KPI alerts, on the same figures (one per client + channel + KPI, in the AM's thread).
  const kpi = await runKpiAlerts(deps, { runId: o.runId });
  out.opened.push(...kpi.opened);
  out.updated.push(...kpi.updated);
  out.closed.push(...kpi.closed);

  return out;
}

/** "Critical overspend" for a stored type. */
export const typeName = alertTypeName;
