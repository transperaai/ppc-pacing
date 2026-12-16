import type { ChannelDeal, Client, PpcStatus } from "./clients";

// What PPC Status means for pacing and alerts (F-04, AC-18). One place decides it,
// so the Clients screen, the board, alerts and Slack all agree.
//
// - Active: paced and alerted. Paused: shown, no alerts. Ended: on the collapsed
//   "Not active" list, history kept, not paced.
// - The client level wins: a Paused or Ended client overrides its channel deals.
// - Removed in HubSpot (deleted, or moved out of the Performance Pipeline) counts as Ended.
// - A deal with no Performance Channel (or "Other") needs setup and is never paced.
// - Mute alerts until a date (app only) silences a client's alerts up to and including that date.

export type LineState = {
  /** The status that applies once the client level is taken into account. */
  status: PpcStatus;
  removed: boolean;
  needsSetup: boolean;
  /** Spend is paced against budget. */
  paced: boolean;
  /** Alerts are raised (paced, not Paused, not muted). */
  alerted: boolean;
  /** Paced but no Windsor account linked yet, so there is nothing to pace (accounts are linked in ticket #8). */
  waitingForData: boolean;
  /** The words shown for the line. */
  label: LineLabel;
};

export type LineLabel = "Waiting for data" | "Active" | "Needs setup" | "Paused" | "Ended" | "Removed in HubSpot";

export const isMuted = (client: Pick<Client, "muteUntil">, today: string) => !!client.muteUntil && client.muteUntil >= today;

export function clientStatus(client: Pick<Client, "ppcStatus" | "removedInHubspotAt">): PpcStatus {
  return client.removedInHubspotAt ? "ended" : (client.ppcStatus ?? "active");
}

export function lineState(
  client: Pick<Client, "ppcStatus" | "removedInHubspotAt" | "muteUntil">,
  deal: Pick<ChannelDeal, "channel" | "ppcStatus" | "removedInHubspotAt">,
  o: { today: string; hasLinkedAccount?: boolean },
): LineState {
  const removed = !!deal.removedInHubspotAt;
  const dealStatus: PpcStatus = removed ? "ended" : deal.ppcStatus;
  const top = clientStatus(client);
  const status: PpcStatus = top === "ended" || dealStatus === "ended" ? "ended" : top === "paused" || dealStatus === "paused" ? "paused" : "active";
  const needsSetup = deal.channel === null;
  const paced = status === "active" && !needsSetup;
  const alerted = paced && !isMuted(client, o.today);
  const waitingForData = paced && !o.hasLinkedAccount;
  const label: LineLabel =
    removed ? "Removed in HubSpot"
    : status === "ended" ? "Ended"
    : needsSetup ? "Needs setup"
    : status === "paused" ? "Paused"
    : waitingForData ? "Waiting for data"
    : "Active";
  return { status, removed, needsSetup, paced, alerted, waitingForData, label };
}

export type ClientView = {
  /** "not_active" when the client is Ended or removed, or every channel deal is. */
  status: PpcStatus | "not_active";
  active: boolean;
  muted: boolean;
  needsSetup: number;
  waitingForData: boolean;
  /** Channel lines still shown on the client (not Ended). */
  liveLines: ChannelDeal[];
  /** Ended or removed lines, kept for the record. */
  endedLines: ChannelDeal[];
};

/** `linkedDealIds`: channel deals with a linked Windsor account (ticket #5), so they aren't "Waiting for data". */
export function clientView(client: Client, deals: ChannelDeal[], today: string, linkedDealIds?: ReadonlySet<string>): ClientView {
  const own = deals.filter((d) => d.clientId === client.id);
  const states = own.map((d) => ({ d, s: lineState(client, d, { today, hasLinkedAccount: linkedDealIds?.has(d.id) }) }));
  const live = states.filter((x) => x.s.status !== "ended");
  const top = clientStatus(client);
  const notActive = top === "ended" || live.length === 0;
  return {
    status: notActive ? "not_active" : top === "paused" || live.every((x) => x.s.status === "paused") ? "paused" : "active",
    active: !notActive,
    muted: isMuted(client, today),
    needsSetup: live.filter((x) => x.s.needsSetup).length,
    waitingForData: live.some((x) => x.s.waitingForData),
    liveLines: live.map((x) => x.d),
    endedLines: states.filter((x) => x.s.status === "ended").map((x) => x.d),
  };
}

/** Today's date in Melbourne (YYYY-MM-DD), the agency's day. */
export function agencyToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Melbourne" }).format(now);
}
