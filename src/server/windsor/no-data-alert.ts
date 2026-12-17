import { ALERT_TYPES, ordinal } from "@/lib/alerts";
import { pacingCommand, ROUTER_SEVERITY, routerTitle, type RouterAlert } from "@/lib/alert-router";
import { CHANNEL_LABELS, type Channel, type Client } from "@/lib/clients";
import { env } from "@/lib/env";
import { router } from "../connectors";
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

/** A Slack user id or a name as message text: <@id> for an id, otherwise @name. */
export const slackMention = (target: string) => (/^[UW][A-Z0-9]{2,}$/.test(target) ? `<@${target}>` : `@${target}`);

/** The AM's Slack mention as text, for messages posted straight to Slack (budget alerts, ticket #14): <@id> if Team has it, otherwise @name. */
export async function mention(deps: Deps, am: string | null): Promise<string> {
  if (!am) return "No AM set";
  const [m] = await mentionTarget(deps, am);
  return slackMention(m ?? am);
}

const clientLink = (clientId: string, ref: string) => `${env.appUrl()}/clients/${clientId}?tab=alerts&alert=${ref}#alert-${ref}`;

/** Send one alert to the router. A router that can't be reached never stops the load: the alert is still in the Alerts log, and the failed call is in the HTTP log. */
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
    await router.close(deps.outbound, { ref: a.ref, test: await deps.testMode(), reason: a.closedReason }, { actorId });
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
    await send(
      deps,
      {
        ref: alert.ref,
        title: routerTitle(`No data: ${a.client.name} ${label}. ${a.reason} ${old} Nothing is paced on them until the data is back.`),
        severity: ROUTER_SEVERITY.high,
        link: clientLink(a.client.id, alert.ref),
        command: pacingCommand(a.client.name),
        mentions: await mentionTarget(deps, a.client.accountManager ?? null),
      },
      `No data alert ${alert.ref} to the alert router`,
      a.actorId,
    );
  }
  return alert.ref;
}

/** Send a newly opened immediate alert through the router, tagging the client's AM, with its reference and link (F-15). */
export async function postImmediateAlert(deps: Deps, a: { alert: Alert; client: Client; typeName: string; actorId: string | null }): Promise<void> {
  const label = a.alert.channel ? CHANNEL_LABELS[a.alert.channel as Channel] : null;
  await send(
    deps,
    {
      ref: a.alert.ref,
      title: routerTitle(`${a.typeName}: ${a.client.name}${label ? ` ${label}` : ""}. ${a.alert.detail}`),
      severity: ROUTER_SEVERITY[a.alert.severity ?? "critical"],
      link: clientLink(a.client.id, a.alert.ref),
      command: pacingCommand(a.client.name),
      mentions: await mentionTarget(deps, a.client.accountManager ?? null),
    },
    `${a.typeName} alert ${a.alert.ref} to the alert router`,
    a.actorId,
  );
}

/** Who to tag when escalating (Team: active users marked as escalation contacts): Slack ids, or names. */
export async function escalationMentions(deps: Deps): Promise<string[]> {
  return (await deps.users.list()).filter((u) => u.active && u.isEscalationContact).map((u) => u.slackUserId ?? u.name ?? u.email);
}

/**
 * Remind the AM that an alert marked known is still there once its "remind me again" day
 * has come (Austin's QA of PR 44). From the 2nd reminder the escalation contacts are tagged too.
 */
export async function postAlertReminder(
  deps: Deps,
  a: { alert: Alert; client: Client | null; typeName: string; escalate: boolean; actorId: string | null },
): Promise<void> {
  const label = a.alert.channel ? CHANNEL_LABELS[a.alert.channel as Channel] : null;
  const link = a.client ? clientLink(a.client.id, a.alert.ref) : `${env.appUrl()}/clients/accounts`;
  const known = a.alert.knownBy ? `Marked known by ${a.alert.knownBy}${a.alert.knownNote ? ` ("${a.alert.knownNote}")` : ""}, and it's still there.` : "It was marked known and it's still there.";
  const escalated = a.escalate ? await escalationMentions(deps) : [];
  const escalation = a.escalate ? ` Escalated${escalated.length ? "" : " (no escalation contacts are set on Team)"}: this is the ${ordinal(a.alert.reminders)} reminder with no fix.` : "";
  const am = await mentionTarget(deps, a.client?.accountManager ?? a.alert.accountManager ?? null);
  await send(
    deps,
    {
      ref: a.alert.ref,
      title: routerTitle(
        `${ordinal(a.alert.reminders)} reminder: ${a.typeName}${a.client ? `: ${a.client.name}` : ""}${label ? ` ${label}` : ""}. ${known}${escalation} Resolve it, or mark it known again with when to check back.`,
      ),
      severity: ROUTER_SEVERITY[a.alert.severity ?? "high"],
      link,
      command: a.client ? pacingCommand(a.client.name) : "/pacing",
      mentions: [...am, ...escalated.filter((e) => !am.includes(e))],
    },
    `Reminder ${a.alert.reminders} for alert ${a.alert.ref} to the alert router`,
    a.actorId,
  );
}
