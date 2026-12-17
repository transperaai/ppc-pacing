import { isBigChange, sameMoney, shareTotal } from "./budget-edit";
import { CHANNEL_LABELS, type ChannelDeal, type Client, type SizeBand } from "./clients";

// HubSpot budget changes: apply or hold (ticket #14; F-07; AC-16). Plain functions: given
// what HubSpot now says and what the app has, which budget changes just apply and which wait
// for a person. The server side (src/server/budget/hubspot-changes.ts) holds, applies,
// writes back, tells Slack and escalates.
//
// - Small change: applies straight away (an FYI in Slack tags the AM).
// - Big change (the same size-band rule as Edit budget: both the % and the $ reached): held.
//   Pacing keeps the current budget until someone confirms it or keeps the old value.
// - A change to a budget that a scheduled app change is about to change is always held,
//   whatever its size, so the AM picks which one stands.
// - Turned into app values the same way as Edit budget: a channel change moves the monthly
//   budget by the same amount; a monthly-only change is shared across the channels in proportion.

/** Size bands by the client total a month (agreed in the settings inventory, §9): Small under $5k, Medium $5k–$20k, Large over $20k. */
export const SIZE_BAND_LIMITS = { smallBelow: 5000, largeAbove: 20000 } as const;

/** The band a client total puts a client in. No total: no band (judged as Medium). */
export function sizeBandFor(total: number | null | undefined): SizeBand | null {
  if (total === null || total === undefined) return null;
  if (total < SIZE_BAND_LIMITS.smallBelow) return "small";
  if (total > SIZE_BAND_LIMITS.largeAbove) return "large";
  return "medium";
}

/** How long a held change waits before the escalation contacts are tagged, then how often they're reminded. */
export const HELD_ESCALATE_AFTER_HOURS = 24;
export const HELD_REMIND_EVERY_DAYS = 3;

export type HubspotBudgetChange = {
  clientId: string;
  /** null: the client total (Client Total Budget). */
  dealId: string | null;
  label: string;
  before: number | null;
  after: number | null;
  big: boolean;
  /** The scheduled app change (Edit budget save) this clashes with. */
  conflictEditId: number | null;
};

/** A scheduled app change, as far as the rule needs to know. */
export type ScheduledEdit = { id: number; clientId: string; totalAfter: number | null; channels: { dealId: string }[] };

export const channelLabel = (d: Pick<ChannelDeal, "channel" | "dealName">) => (d.channel ? CHANNEL_LABELS[d.channel] : d.dealName);

/**
 * The budget changes HubSpot made to one client, judged. `hubspot` is what HubSpot says now
 * (undefined: not read this time). Only channel deals the app paces count. A channel change
 * wins over a change to the total in the same sync (the total follows the channels).
 */
export function judgeClient(o: {
  client: Client;
  deals: ChannelDeal[];
  hubspot: { total?: number | null; deals: Map<string, number | null | undefined> };
  scheduled: ScheduledEdit[];
  /** Budgets with a held change already waiting: the newest HubSpot value updates that one instead. */
  waiting: { dealIds: Set<string>; total: boolean };
}): HubspotBudgetChange[] {
  const { client } = o;
  const band = client.sizeBand ?? sizeBandFor(client.totalBudget);
  const mine = o.deals.filter((d) => d.clientId === client.id && d.channel && !d.removedInHubspotAt);
  const pending = o.scheduled.filter((e) => e.clientId === client.id);
  const out: HubspotBudgetChange[] = [];
  for (const d of mine) {
    if (o.waiting.dealIds.has(d.id) || !o.hubspot.deals.has(d.id)) continue;
    const now = o.hubspot.deals.get(d.id);
    if (now === undefined || same(now, d.monthlyBudget)) continue;
    // An emptied budget isn't an amount to check: the sync takes it, and #16's Budget missing (on the 1st) or No budget shows it.
    if (now === null) continue;
    const conflict = pending.find((e) => e.channels.some((c) => c.dealId === d.id));
    out.push({ clientId: client.id, dealId: d.id, label: channelLabel(d), before: d.monthlyBudget ?? null, after: now, big: isBigChange(band, d.monthlyBudget ?? null, now), conflictEditId: conflict?.id ?? null });
  }
  if (out.length || o.waiting.total || o.hubspot.total === undefined) return out;
  const t = o.hubspot.total;
  if (t === null || same(t, client.totalBudget)) return out;
  // A monthly-only change: the channels follow, so it clashes with any scheduled change to this client.
  const conflict = pending[0];
  return [{ clientId: client.id, dealId: null, label: "Monthly budget", before: client.totalBudget ?? null, after: t, big: isBigChange(band, client.totalBudget ?? null, t), conflictEditId: conflict?.id ?? null }];
}

/** The same amount, and both empty or both set. */
const same = (a: number | null | undefined, b: number | null | undefined) => (a == null) === (b == null) && sameMoney(a, b);

export const isHeld = (c: HubspotBudgetChange) => c.big || c.conflictEditId !== null;

export type AppValues = {
  total: { before: number | null; after: number | null } | null;
  channels: { dealId: string; label: string; before: number | null; after: number }[];
};

/**
 * What the app's budgets become when HubSpot changes are applied, the Edit budget way: a channel
 * change moves the monthly budget by the same amount; a monthly-only change is shared across the
 * client's channels in proportion (the biggest channel takes the rounding).
 */
export function appValuesFor(client: Client, deals: ChannelDeal[], changes: Pick<HubspotBudgetChange, "dealId" | "before" | "after">[]): AppValues {
  const mine = deals.filter((d) => d.clientId === client.id && d.channel && !d.removedInHubspotAt);
  const ch = changes.filter((c) => c.dealId !== null);
  if (ch.length) {
    const delta = ch.reduce((s, c) => s + ((c.after ?? 0) - (c.before ?? 0)), 0);
    const before = client.totalBudget ?? null;
    return {
      total: before === null || Math.abs(delta) < 0.005 ? null : { before, after: Math.round((before + delta) * 100) / 100 },
      channels: ch.map((c) => {
        const d = mine.find((x) => x.id === c.dealId);
        return { dealId: c.dealId!, label: d ? channelLabel(d) : "Channel", before: c.before, after: c.after ?? 0 };
      }),
    };
  }
  const t = changes.find((c) => c.dealId === null);
  if (!t) return { total: null, channels: [] };
  const active = mine.filter((d) => d.ppcStatus === "active");
  const share = t.after === null ? {} : shareTotal(t.after, (active.length ? active : mine).map((d) => ({ id: d.id, amount: d.monthlyBudget ?? 0 })));
  return {
    total: { before: t.before, after: t.after },
    channels: Object.entries(share)
      .map(([dealId, after]) => {
        const d = mine.find((x) => x.id === dealId)!;
        return { dealId, label: channelLabel(d), before: d.monthlyBudget ?? null, after };
      })
      .filter((c) => !sameMoney(c.before, c.after)),
  };
}

/** "+20%" / "−75%" / "new". */
export function changeWords(before: number | null, after: number | null) {
  if (before === null || before === 0 || after === null) return "new";
  const pct = Math.round(((after - before) / before) * 100);
  return `${pct >= 0 ? "+" : "−"}${Math.abs(pct)}%`;
}

/** Escalation for a held change: due when it has waited 24 hours, then a reminder every 3 days. */
export function escalationDue(h: { createdAt: string; escalatedAt: string | null; lastRemindedAt: string | null }, now: Date): "escalate" | "remind" | null {
  const t = now.getTime();
  if (!h.escalatedAt) return t - Date.parse(h.createdAt) >= HELD_ESCALATE_AFTER_HOURS * 3_600_000 ? "escalate" : null;
  const last = Date.parse(h.lastRemindedAt ?? h.escalatedAt);
  return t - last >= HELD_REMIND_EVERY_DAYS * 86_400_000 ? "remind" : null;
}

/** When the next escalation step is due (for "Escalates Thu 18 Dec"). */
export function nextEscalation(h: { createdAt: string; escalatedAt: string | null; lastRemindedAt: string | null }): Date {
  if (!h.escalatedAt) return new Date(Date.parse(h.createdAt) + HELD_ESCALATE_AFTER_HOURS * 3_600_000);
  return new Date(Date.parse(h.lastRemindedAt ?? h.escalatedAt) + HELD_REMIND_EVERY_DAYS * 86_400_000);
}

/** A held change as the Budget changes row, the client page and the Confirm pop-up show it. */
export type HeldView = {
  id: number;
  clientId: string;
  clientName: string;
  am: string | null;
  label: string;
  channel: ChannelDeal["channel"];
  oldValue: number | null;
  newValue: number | null;
  words: string;
  changedBy: string | null;
  createdAt: string;
  escalatedAt: string | null;
  reminders: number;
  nextEscalation: string;
  /** The app values Confirm would set: the monthly budget, and the channels that change. */
  confirm: AppValues;
  /** The scheduled app change it clashes with. */
  conflict: { by: string; day: string; amount: number | null } | null;
  status: "waiting" | "confirmed" | "kept";
  resolvedBy: string | null;
  reason: string | null;
  resolvedAt: string | null;
};

export function heldView(
  h: { id: number; clientId: string; dealId: string | null; oldValue: number | null; newValue: number | null; changedBy: string | null; createdAt: string; escalatedAt: string | null; lastRemindedAt: string | null; reminders: number; conflictEditId: number | null; status: HeldView["status"]; resolvedBy: string | null; reason: string | null; resolvedAt: string | null },
  client: Client | undefined,
  deals: ChannelDeal[],
  edits: { id: number; actorName: string; effectiveFrom: string; totalAfter: number | null; channels: { dealId: string; after: number }[] }[],
): HeldView {
  const deal = h.dealId ? deals.find((d) => d.id === h.dealId) : undefined;
  const e = h.conflictEditId ? edits.find((x) => x.id === h.conflictEditId) : undefined;
  const now = deal ? (deal.monthlyBudget ?? null) : (client?.totalBudget ?? null);
  return {
    id: h.id,
    clientId: h.clientId,
    clientName: client?.name ?? "Unknown client",
    am: client?.accountManager ?? null,
    label: deal ? channelLabel(deal) : "Monthly budget",
    channel: deal?.channel ?? null,
    oldValue: h.oldValue,
    newValue: h.newValue,
    words: changeWords(h.oldValue, h.newValue),
    changedBy: h.changedBy,
    createdAt: h.createdAt,
    escalatedAt: h.escalatedAt,
    reminders: h.reminders,
    nextEscalation: nextEscalation(h).toISOString(),
    confirm: client ? appValuesFor(client, deals, [{ dealId: h.dealId, before: now, after: h.newValue }]) : { total: null, channels: [] },
    conflict: e ? { by: e.actorName, day: e.effectiveFrom, amount: h.dealId ? (e.channels.find((c) => c.dealId === h.dealId)?.after ?? null) : e.totalAfter } : null,
    status: h.status,
    resolvedBy: h.resolvedBy,
    reason: h.reason,
    resolvedAt: h.resolvedAt,
  };
}
