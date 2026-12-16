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
    await slack.postMessage(deps.outbound, { channel: ALERTS_SLACK_CHANNEL, text, purpose: `No data alert ${alert.ref} to Slack` }, { actorId: a.actorId });
  }
  return alert.ref;
}

/** Post a newly opened immediate alert to the pacing channel, tagging the client's AM, with its reference and link (F-15). */
export async function postImmediateAlert(deps: Deps, a: { alert: Alert; client: Client; typeName: string; actorId: string | null }): Promise<void> {
  const label = a.alert.channel ? CHANNEL_LABELS[a.alert.channel as Channel] : null;
  const link = `${env.appUrl()}/clients/${a.client.id}?tab=activity&alert=${a.alert.ref}#alert-${a.alert.ref}`;
  const text = [
    `:red_circle: *${a.typeName}* · ${a.alert.ref} · ${a.client.name}${label ? ` · ${label}` : ""}`,
    `${await mention(deps, a.client.accountManager ?? null)} ${a.alert.detail}`,
    link,
  ].join("\n");
  await slack.postMessage(deps.outbound, { channel: ALERTS_SLACK_CHANNEL, text, purpose: `${a.typeName} alert ${a.alert.ref} to Slack` }, { actorId: a.actorId });
}
