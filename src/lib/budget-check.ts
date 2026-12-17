import { CHANNEL_LABELS, PPC_STATUS_LABELS, type ChannelDeal, type Client, type PpcStatus } from "@/lib/clients";
import { COMPANY_PROPS, DEAL_PROPS, parseMoney, text } from "@/lib/hubspot/fields";
import type { Snapshot } from "@/lib/hubspot/reconcile";

// Ticket #15 (F-08, F-09; AC-17, AC-19): keeping the two budget levels honest, and the app
// and HubSpot in step. Pure: the server opens and closes the alerts.

export const BUDGET_MISMATCH = "budget_mismatch";
export const RECONCILE_DRIFT = "hubspot_drift";
/** Ticket #14: a big HubSpot change (or one that clashes with a scheduled change) waiting to be confirmed. */
export const HUBSPOT_CHANGE_HELD = "hubspot_change_held";

/** Alert type → the words people see (Activity, the client page). */
export const ALERT_TYPE_LABELS: Record<string, string> = {
  no_data: "No data",
  out_of_sync: "Out of sync",
  [RECONCILE_DRIFT]: "Out of sync",
  [BUDGET_MISMATCH]: "Budget mismatch",
  [HUBSPOT_CHANGE_HELD]: "HubSpot change waiting",
};

const cents = (n: number) => Math.round(n * 100);
const usd = (n: number | null) => (n === null ? "empty" : `$${n.toLocaleString("en-AU", { maximumFractionDigits: 2 })}`);

/** The channels a client total is checked against: active, not removed in HubSpot. */
export const activeDeals = (clientId: string, deals: ChannelDeal[]) =>
  deals.filter((d) => d.clientId === clientId && d.ppcStatus === "active" && !d.removedInHubspotAt);

export type Mismatch = { total: number; channels: number; gap: number };

/**
 * F-08: the Client Total Budget against the sum of the active channel deal budgets. Null
 * when they match (to the cent), when the client isn't active, or when there's nothing to
 * compare (no total in HubSpot, or no active channel).
 */
export function budgetMismatch(client: Client, deals: ChannelDeal[]): Mismatch | null {
  if (client.removedInHubspotAt || client.mergedInto || (client.ppcStatus ?? "active") !== "active") return null;
  if (client.totalBudget === null || client.totalBudget === undefined) return null;
  const own = activeDeals(client.id, deals);
  if (!own.length) return null;
  const channels = own.reduce((s, d) => s + (d.monthlyBudget ?? 0), 0);
  if (cents(channels) === cents(client.totalBudget)) return null;
  return { total: client.totalBudget, channels, gap: (cents(client.totalBudget) - cents(channels)) / 100 };
}

export function mismatchWords(m: Mismatch) {
  const gap = usd(Math.abs(m.gap));
  return {
    title: "Client total and channels don't add up",
    detail: `Client Total Budget is ${usd(m.total)}; the channel budgets add up to ${usd(m.channels)} (${gap} ${m.gap > 0 ? "less than the total" : "more than the total"}). Pacing uses the channel budgets. Fix either side, in HubSpot or with Edit budget, and this closes.`,
  };
}

// ---------- Nightly reconcile (F-09) ----------

export type DriftField = "Client Total Budget" | "Client Channel Budget" | "Deal stage";

export type Drift = {
  clientId: string;
  clientName: string;
  /** null for the client total (client level). */
  dealId: string | null;
  channel: ChannelDeal["channel"];
  channelLabel: string | null;
  field: DriftField;
  app: string;
  hubspot: string;
};

export type DriftInput = {
  snapshot: Snapshot;
  clients: Client[];
  deals: ChannelDeal[];
  /** Pipeline stage id → status (stageStatuses). */
  stages: Record<string, PpcStatus | null>;
  /** Channel deals (app ids) with a big HubSpot change waiting: already on Budget changes, not drift. */
  heldDealIds: ReadonlySet<string>;
  /** Clients (app ids) whose client total has a big HubSpot change waiting. */
  heldTotalClientIds: ReadonlySet<string>;
  /** HubSpot objects the app is writing right now ("company:<id>" / "deal:<id>"): mid-save, not drift. */
  writing: ReadonlySet<string>;
};

/**
 * Every budget and status the app holds that HubSpot doesn't. Compares the app's records
 * with what HubSpot says right now (no masking of the app's own values). Removed, merged
 * and ended records are left alone: the 15-minute check owns those moves.
 */
export function findDrift(input: DriftInput): Drift[] {
  const out: Drift[] = [];
  const companies = new Map(input.snapshot.companies.map((c) => [c.id, c]));
  const hsDeals = new Map(input.snapshot.deals.map((d) => [d.id, d]));
  for (const c of input.clients) {
    if (c.removedInHubspotAt || c.mergedInto || !c.hubspotCompanyId) continue;
    const co = companies.get(c.hubspotCompanyId);
    if (!co) continue;
    if (!input.heldTotalClientIds.has(c.id) && !input.writing.has(`company:${co.id}`) && COMPANY_PROPS.totalBudget in co.properties) {
      const hs = parseMoney(co.properties[COMPANY_PROPS.totalBudget]);
      const app = c.totalBudget ?? null;
      if ((hs === null ? null : cents(hs)) !== (app === null ? null : cents(app))) {
        out.push({ clientId: c.id, clientName: c.name, dealId: null, channel: null, channelLabel: null, field: "Client Total Budget", app: usd(app), hubspot: usd(hs) });
      }
    }
    for (const d of input.deals.filter((x) => x.clientId === c.id && !x.removedInHubspotAt && x.ppcStatus !== "ended" && x.hubspotDealId)) {
      const hd = hsDeals.get(d.hubspotDealId!);
      const base = { clientId: c.id, clientName: c.name, dealId: d.id, channel: d.channel, channelLabel: d.channel ? CHANNEL_LABELS[d.channel] : d.dealName };
      if (!hd) {
        out.push({ ...base, field: "Deal stage", app: PPC_STATUS_LABELS[d.ppcStatus], hubspot: "Not in the Performance Pipeline" });
        continue;
      }
      const stage = input.stages[text(hd.properties[DEAL_PROPS.stage]) ?? ""] ?? null;
      if (stage !== d.ppcStatus) {
        out.push({ ...base, field: "Deal stage", app: PPC_STATUS_LABELS[d.ppcStatus], hubspot: stage ? PPC_STATUS_LABELS[stage] : "Not a client stage" });
      }
      if (input.heldDealIds.has(d.id) || input.writing.has(`deal:${hd.id}`) || !(DEAL_PROPS.budget in hd.properties)) continue;
      const hs = parseMoney(hd.properties[DEAL_PROPS.budget]);
      const app = d.monthlyBudget ?? null;
      if ((hs === null ? null : cents(hs)) !== (app === null ? null : cents(app))) {
        out.push({ ...base, field: "Client Channel Budget", app: usd(app), hubspot: usd(hs) });
      }
    }
  }
  return out;
}

/** One alert per client and channel (the client total sits on the client, channel empty). */
export function driftAlerts(drift: Drift[]) {
  const groups = new Map<string, Drift[]>();
  for (const d of drift) {
    const k = `${d.clientId}|${d.channel ?? ""}`;
    groups.set(k, [...(groups.get(k) ?? []), d]);
  }
  return [...groups.values()].map((ds) => {
    const f = ds[0];
    const where = f.channelLabel ? `${f.clientName}, ${f.channelLabel}` : f.clientName;
    return {
      clientId: f.clientId,
      channel: f.channel,
      title: `Out of sync with HubSpot: ${where}`,
      detail: `${ds.map((d) => `${d.field}: the app has ${d.app}, HubSpot has ${d.hubspot}`).join(". ")}. Found by the HubSpot reconcile; neither value was changed. Decide which is right and fix the other, in HubSpot or with Edit budget.`,
      drift: ds,
    };
  });
}
