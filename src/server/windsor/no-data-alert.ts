import { ALERT_TYPES, ordinal } from "@/lib/alerts";
import { pacingCommand, ROUTER_SEVERITY, routerTitle, type RouterAlert } from "@/lib/alert-router";
import { CHANNEL_LABELS, type Channel, type Client } from "@/lib/clients";
import { env } from "@/lib/env";
import { SLACK_KEYS } from "@/lib/settings/catalogue";
import { resolveSetting } from "@/lib/settings/resolve";
import { criticalOverspend, criticalUnderpacing, escalationDm, noData, reminder, spendStopped, spendWithNoBudget, type AlertWhere, type ChannelFacts, type SlackAlert } from "@/lib/slack-messages";
import { router } from "../connectors";
import { slackMention } from "@/lib/slack-summary";
import type { Alert, Deps } from "../deps";

// The No data alert (F-14, AC-03). One per client channel while its data is missing:
// a second failed load updates the open alert instead of opening another, and only a
// new alert is sent. Ticket #10's engine sends its other immediate alerts the same way
// (postImmediateAlert). Ticket #11: every alert goes out through Aperitif's shared alert
// router, which lays it out in the four lines, counts repeats and posts it to Slack;
// when the app closes an alert it tells the router (routerClose). Ticket #12 adds the
// 9:00 summary and the AM's own thread.

const shortDate = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });

/** Who to tag for the AM: their Slack id if Team has it, otherwise their name. None when the client has no AM. */
export async function mentionTarget(deps: Deps, am: string | null): Promise<string[]> {
  if (!am) return [];
  const user = (await deps.users.list()).find((u) => u.name?.toLowerCase() === am.toLowerCase() && u.slackUserId);
  return [user?.slackUserId ?? am];
}

const clientLink = (clientId: string, ref: string) => `${env.appUrl()}/clients/${clientId}?tab=alerts&alert=${ref}#alert-${ref}`;

/** Send one alert to the router. A router that can't be reached never stops the load: the alert is still in the Alerts log, and the failed call is in the HTTP log. */
/** The linked ad account for a client channel, for the "Open in <platform>" link (issue 61). */
export async function accountOf(deps: Deps, clientId: string, channel: string | null): Promise<string | null> {
  const deal = (await deps.deals.list()).find((d) => d.clientId === clientId && d.channel === channel);
  if (!deal) return null;
  return (await deps.linkedAccounts.list()).find((l) => l.dealId === deal.id)?.accountId ?? null;
}

async function send(deps: Deps, a: Omit<RouterAlert, "source" | "test">, purpose: string, actorId: string | null) {
  try {
    await router.send(deps.outbound, { ...a, source: "app", test: await deps.testMode() }, { purpose }, { actorId });
  } catch {
    // Logged by the HTTP layer.
  }
}

/** Tell the router an alert it was sent has closed, so its open-alerts list matches the app's. */
export async function routerClose(deps: Deps, a: Alert, actorId: string | null = null): Promise<void> {
  const sent = (ALERT_TYPES as Record<string, { route: string } | undefined>)[a.type]?.route === "immediate" || a.reminders > 0;
  if (!sent) return; // never sent to the router
  try {
    // Settings → Slack → Reply when an alert closes (Austin, 18 Dec): off closes it quietly.
    const quiet = resolveSetting(SLACK_KEYS.closedReplies, await deps.settingsStore.list()).value === false;
    await router.close(deps.outbound, { ref: a.ref, test: await deps.testMode(), reason: a.closedReason, quiet }, { actorId });
  } catch {
    // Logged by the HTTP layer.
  }
}

export async function postNoDataAlert(
  deps: Deps,
  a: { client: Client; channel: Channel; reason: string; lastGoodDate: string | null; runId: number; actorId: string | null },
): Promise<string> {
  const label = CHANNEL_LABELS[a.channel];
  const old = a.lastGoodDate ? `The ${label} figures shown are from the last good load (to ${shortDate(a.lastGoodDate)}) and are marked "out of date".` : `There are no earlier ${label} figures to show.`;
  const { alert, created } = await deps.alerts.open({
    type: "no_data",
    prefix: "ND",
    clientId: a.client.id,
    channel: a.channel,
    accountManager: a.client.accountManager ?? null,
    title: `No data: ${a.client.name} ${label}`,
    detail: `${a.reason} ${old}`,
    route: "immediate",
    severity: "high",
    runId: a.runId,
  });
  if (created) {
    const where: AlertWhere = { clientName: a.client.name, channel: a.channel, appLink: clientLink(a.client.id, alert.ref), accountId: await accountOf(deps, a.client.id, a.channel) };
    const m = noData(where, { lastGoodDate: a.lastGoodDate, reason: a.reason });
    await send(
      deps,
      {
        ref: alert.ref,
        title: m.title,
        layout: m.layout,
        severity: ROUTER_SEVERITY.high,
        link: where.appLink,
        command: pacingCommand(a.client.name),
        mentions: await mentionTarget(deps, a.client.accountManager ?? null),
      },
      `No data alert ${alert.ref} to the alert router`,
      a.actorId,
    );
  }
  return alert.ref;
}

/** The agreed message for an alert type (issue 61), or null for a type with no layout of its own. */
function messageFor(type: string, where: AlertWhere, o: { facts: ChannelFacts | null; paused: boolean; spentDayBefore: number | null }): SlackAlert | null {
  const f = o.facts;
  if (type === "critical_overspend" && f) return criticalOverspend(where, f);
  if (type === "critical_underpacing" && f) return criticalUnderpacing(where, f);
  if (type === "spend_stopped" && f) return spendStopped(where, { ...f, spentDayBefore: o.spentDayBefore });
  if (type === "no_budget") return spendWithNoBudget(where, { paused: o.paused, spentYesterday: f?.spentYesterday ?? null, spentMonth: f?.spent ?? null });
  return null;
}

/** Send a newly opened immediate alert through the router, tagging the client's AM, with its links (F-15; layout from issue 61). */
export async function postImmediateAlert(
  deps: Deps,
  a: { alert: Alert; client: Client; typeName: string; actorId: string | null; facts?: ChannelFacts | null; accountId?: string | null; paused?: boolean; spentDayBefore?: number | null },
): Promise<void> {
  const channel = a.alert.channel as Channel | null;
  const label = channel ? CHANNEL_LABELS[channel] : null;
  const link = clientLink(a.client.id, a.alert.ref);
  const m = channel
    ? messageFor(a.alert.type, { clientName: a.client.name, channel, appLink: link, accountId: a.accountId ?? null }, { facts: a.facts ?? null, paused: a.paused ?? false, spentDayBefore: a.spentDayBefore ?? null })
    : null;
  await send(
    deps,
    {
      ref: a.alert.ref,
      title: m ? m.title : routerTitle(`${a.typeName}: ${a.client.name}${label ? ` ${label}` : ""}. ${a.alert.detail}`),
      layout: m?.layout ?? null,
      severity: ROUTER_SEVERITY[a.alert.severity ?? "critical"],
      link,
      command: pacingCommand(a.client.name),
      mentions: await mentionTarget(deps, a.client.accountManager ?? null),
    },
    `${a.typeName} alert ${a.alert.ref} to the alert router`,
    a.actorId,
  );
}

/** The AM's Slack mention as text, for message text: <@id> if Team has it, otherwise @name. */
export async function mention(deps: Deps, am: string | null): Promise<string> {
  if (!am) return "No AM set";
  const [m] = await mentionTarget(deps, am);
  return slackMention(m ?? am);
}

/** Who to tag when escalating (Team: active users marked as escalation contacts): Slack ids, or names. */
export async function escalationMentions(deps: Deps): Promise<string[]> {
  return (await deps.users.list()).filter((u) => u.active && u.isEscalationContact).map((u) => u.slackUserId ?? u.name ?? u.email);
}

/** Escalation contacts' Slack user IDs, for the private message (issue 61: they're told privately, not tagged in the channel). */
export async function escalationIds(deps: Deps): Promise<{ ids: string[]; missing: string[] }> {
  const people = (await deps.users.list()).filter((u) => u.active && u.isEscalationContact);
  return { ids: people.filter((u) => u.slackUserId).map((u) => u.slackUserId!), missing: people.filter((u) => !u.slackUserId).map((u) => u.name ?? u.email) };
}

/**
 * Remind the AM that an alert marked known is still there once its "remind me again" day
 * has come (Austin's QA of PR 44). From the 2nd reminder it's escalated: the channel post
 * still tags only the AM, and each escalation contact gets a private message (issue 61).
 */
export async function postAlertReminder(
  deps: Deps,
  a: { alert: Alert; client: Client | null; typeName: string; escalate: boolean; actorId: string | null; facts?: ChannelFacts | null; accountId?: string | null },
): Promise<void> {
  const channel = a.alert.channel as Channel | null;
  const link = a.client ? clientLink(a.client.id, a.alert.ref) : `${env.appUrl()}/clients/accounts`;
  const am = await mentionTarget(deps, a.client?.accountManager ?? a.alert.accountManager ?? null);
  const where: AlertWhere | null = a.client && channel ? { clientName: a.client.name, channel, appLink: link, accountId: a.accountId ?? null } : null;
  const m = where
    ? reminder(where, {
        typeName: a.typeName,
        n: a.alert.reminders,
        escalated: a.escalate,
        knownBy: a.alert.knownBy,
        knownNote: a.alert.knownNote,
        knownOn: a.alert.knownAt ? a.alert.knownAt.slice(0, 10) : null,
        facts: a.facts ?? null,
      })
    : null;
  await send(
    deps,
    {
      ref: a.alert.ref,
      title: m ? m.title : routerTitle(`${ordinal(a.alert.reminders)} reminder: ${a.typeName}${a.client ? `: ${a.client.name}` : ""}. Resolve it, or mark it known again with when to check back.`),
      layout: m?.layout ?? { icon: a.escalate ? "🚨" : "🔔", links: [{ text: "Open in PPC Pacing", url: link }] },
      severity: ROUTER_SEVERITY[a.alert.severity ?? "high"],
      link,
      command: a.client ? pacingCommand(a.client.name) : "/pacing",
      mentions: am,
    },
    `Reminder ${a.alert.reminders} for alert ${a.alert.ref} to the alert router`,
    a.actorId,
  );
  if (a.escalate && where) {
    const { ids } = await escalationIds(deps);
    if (ids.length) {
      try {
        await router.dm(deps.outbound, { users: ids, text: escalationDm(where, { typeName: a.typeName, n: a.alert.reminders }), test: await deps.testMode(), purpose: `Escalation of ${a.alert.ref}: private message` }, { actorId: a.actorId });
      } catch {
        // Logged by the HTTP layer.
      }
    }
  }
}
