import { ordinal } from "@/lib/alerts";
import { CHANNEL_LABELS, type Channel, type Client } from "@/lib/clients";
import { env } from "@/lib/env";
import { slack } from "../connectors";
import type { Alert, Deps } from "../deps";

// The No data alert (F-14, AC-03). One per client channel while its data is missing:
// a second failed load updates the open alert instead of opening another, and only a
// new alert is posted to Slack. Ticket #10's engine posts its other immediate alerts the
// same way (postImmediateAlert); ticket #11 moves posting to the shared alert router and
// ticket #12 adds the 9:00 summary and the AM's own thread.

export const ALERTS_SLACK_CHANNEL = "#ppc-pacing";

const shortDate = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });

/** The AM's Slack mention: their Slack id if Team has it, otherwise their name. */
export async function mention(deps: Deps, am: string | null): Promise<string> {
  if (!am) return "No AM set";
  const user = (await deps.users.list()).find((u) => u.name?.toLowerCase() === am.toLowerCase() && u.slackUserId);
  return user ? `<@${user.slackUserId}>` : `@${am}`;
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
    const link = `${env.appUrl()}/clients/${a.client.id}`;
    const text = [
      `:red_circle: *No data* · ${alert.ref} · ${a.client.name} · ${label}`,
      `${await mention(deps, a.client.accountManager ?? null)} ${a.reason}`,
      `${old} Nothing is paced on them until the data is back.`,
      link,
    ].join("\n");
    await postToSlack(deps, a.actorId, { channel: ALERTS_SLACK_CHANNEL, text, purpose: `No data alert ${alert.ref} to Slack` });
  }
  return alert.ref;
}

/** Post a newly opened immediate alert to the pacing channel, tagging the client's AM, with its reference and link (F-15). */
export async function postImmediateAlert(deps: Deps, a: { alert: Alert; client: Client; typeName: string; actorId: string | null }): Promise<void> {
  const label = a.alert.channel ? CHANNEL_LABELS[a.alert.channel as Channel] : null;
  const link = `${env.appUrl()}/clients/${a.client.id}?tab=alerts&alert=${a.alert.ref}#alert-${a.alert.ref}`;
  const text = [
    `:red_circle: *${a.typeName}* · ${a.alert.ref} · ${a.client.name}${label ? ` · ${label}` : ""}`,
    `${await mention(deps, a.client.accountManager ?? null)} ${a.alert.detail}`,
    link,
  ].join("\n");
  await postToSlack(deps, a.actorId, { channel: ALERTS_SLACK_CHANNEL, text, purpose: `${a.typeName} alert ${a.alert.ref} to Slack` });
}

/** The escalation contacts' Slack mentions (Team: active users marked as escalation contacts). */
export async function escalationMentions(deps: Deps): Promise<string[]> {
  return (await deps.users.list()).filter((u) => u.active && u.isEscalationContact).map((u) => (u.slackUserId ? `<@${u.slackUserId}>` : `@${u.name ?? u.email}`));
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
  const link = a.client ? `${env.appUrl()}/clients/${a.client.id}?tab=alerts&alert=${a.alert.ref}#alert-${a.alert.ref}` : `${env.appUrl()}/clients/accounts`;
  const known = a.alert.knownBy ? `Marked known by ${a.alert.knownBy}${a.alert.knownNote ? ` ("${a.alert.knownNote}")` : ""}, and it's still there.` : "It was marked known and it's still there.";
  const escalated = a.escalate ? await escalationMentions(deps) : [];
  const text = [
    `:bell: *${ordinal(a.alert.reminders)} reminder: ${a.typeName}* · ${a.alert.ref}${a.client ? ` · ${a.client.name}` : ""}${label ? ` · ${label}` : ""}`,
    `${await mention(deps, a.client?.accountManager ?? a.alert.accountManager ?? null)} ${known} ${a.alert.detail}`,
    ...(a.escalate ? [`Escalated${escalated.length ? ` to ${escalated.join(" ")}` : " (no escalation contacts are set on Team)"}: this is the ${ordinal(a.alert.reminders)} reminder with no fix.`] : []),
    "Resolve it, or mark it known again with when to check back.",
    link,
  ].join("\n");
  await postToSlack(deps, a.actorId, { channel: ALERTS_SLACK_CHANNEL, text, purpose: `Reminder ${a.alert.reminders} for alert ${a.alert.ref} to Slack` });
}

/**
 * Post to the pacing channel. A failed post (Slack not connected, or down) is already in the
 * HTTP log; the alert stays open in the app, and the load carries on with the other channels.
 */
async function postToSlack(deps: Deps, actorId: string | null, m: { channel: string; text: string; purpose: string }): Promise<void> {
  try {
    await slack.postMessage(deps.outbound, m, { actorId });
  } catch (e) {
    console.error(`${m.purpose} failed: ${e instanceof Error ? e.message : String(e)}`);
  }
}
