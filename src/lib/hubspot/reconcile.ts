import { CHANNEL_LABELS, PPC_STATUS_LABELS, type ChannelDeal, type Client, type PpcStatus, type RemovedReason } from "@/lib/clients";
import { COMPANY_PROPS, DEAL_PROPS, mergedIds, parseChannel, parseMoney, text } from "./fields";

// Bring the app's clients and channel deals in line with what HubSpot holds (F-01,
// F-04, F-05). Pure: it takes what HubSpot said and what the app has, and returns the
// rows to write and one change-log line per difference. The webhook and the 15-minute
// check both use it, so a change caught late looks exactly like one caught on time.
//
// Rules:
// - The deal stage is the status (agreed with Joe, 15 Dec 2026; see stageStatuses):
//   Closed won is active, Paused is paused, Closed lost / Cancelled / Project Complete
//   are ended, and open sales stages are not a client channel yet.
// - A client is a HubSpot company with at least one Closed won or Paused deal in the
//   Performance Pipeline. Lost, cancelled and open deals the app has never had are
//   ignored, so old and prospective clients don't come in. A deal the app already has
//   that moves to such a stage is kept as Ended, with its history.
// - The client's status follows its channel deals: Active if any is active, else
//   Paused if any is paused, else Ended. HubSpot has no client-level status.
// - Each counted deal is one channel line. A deal with no Performance Channel, or
//   "Other", is kept and flagged Needs setup (channel null). Amount (the retainer) is
//   never read.
// - Nothing is ever deleted. A deal deleted or moved out of the pipeline, or a company
//   deleted, is marked Removed in HubSpot (treated as Ended) and listed once in the
//   next summary. If it comes back, it is restored with its history.
// - A merged company follows the surviving company id. If both were clients, the
//   absorbed one is marked merged and its deals move to the survivor; both histories stay.
// - The AM is the deals' Account Manager (or the company owner, by setting).

export type HsObject = { id: string; properties: Record<string, string | null | undefined> };
export type HsDeal = HsObject & { companyId: string | null };

export type Snapshot = {
  /** "all": the full 15-minute check. Otherwise only these companies were read (webhook). */
  scope: "all" | { companyIds: string[] };
  companies: HsObject[];
  /** Companies asked for that HubSpot no longer has (deleted). */
  missingCompanyIds: string[];
  /** Performance Pipeline deals for the companies read. */
  deals: HsDeal[];
  /** Deals HubSpot answered "not found" for (deleted). */
  goneDealIds: string[];
};

export type NewChange = {
  kind: "client" | "channel deal";
  action: "changed" | "removed";
  subject: string;
  scopeLabel: string;
  clientId: string;
  before: unknown;
  after: unknown;
};

export type SyncPlan = { clients: Client[]; deals: ChannelDeal[]; changes: NewChange[] };

export type ReconcileInput = {
  snapshot: Snapshot;
  clients: Client[];
  deals: ChannelDeal[];
  now: string;
  isTest: boolean;
  /** Setting: use the company owner as AM instead of the deals' Account Manager field. */
  amFromCompanyOwner: boolean;
  /** HubSpot owner id → name, for owner fields and Account Manager values that are owner ids. */
  ownerNames: Record<string, string>;
  /** Performance Pipeline stage id → status (stageStatuses). A stage not listed counts as null. */
  stages: Record<string, PpcStatus | null>;
  newId: () => string;
  /** Test mode: the seed's fixed id for a HubSpot company or deal, so a seeded client re-created in the fake portal gets its seed id back. */
  knownId?: (kind: "company" | "deal", hubspotId: string) => string | undefined;
};

const money = (n: number | null | undefined) => (n === null || n === undefined ? null : n);

export function reconcile(input: ReconcileInput): SyncPlan {
  const { snapshot: snap, now } = input;
  const clients = new Map(input.clients.map((c) => [c.id, { ...c }]));
  const deals = new Map(input.deals.map((d) => [d.id, { ...d }]));
  const touchedClients = new Set<string>();
  const touchedDeals = new Set<string>();
  const newClients = new Set<string>();
  const changes: NewChange[] = [];

  const byCompany = () => {
    const m = new Map<string, Client>();
    for (const c of clients.values()) if (c.hubspotCompanyId && !c.mergedInto) m.set(c.hubspotCompanyId, c);
    return m;
  };
  const dealByHs = new Map<string, ChannelDeal>();
  for (const d of deals.values()) if (d.hubspotDealId) dealByHs.set(d.hubspotDealId, d);

  const ownerName = (v: string | null) => (v && /^\d+$/.test(v) ? (input.ownerNames[v] ?? null) : v);
  const dealSubject = (d: ChannelDeal) => {
    const c = clients.get(d.clientId);
    return d.channel ? `${c?.name ?? ""} · ${CHANNEL_LABELS[d.channel]}` : d.dealName;
  };
  const log = (c: Omit<NewChange, "before" | "after"> & { before?: unknown; after?: unknown }) =>
    changes.push({ before: null, after: null, ...c });
  const setClient = <K extends keyof Client>(c: Client, key: K, value: Client[K], label: string, show?: (v: Client[K]) => unknown) => {
    if ((c[key] ?? null) === (value ?? null)) return;
    log({ kind: "client", action: "changed", subject: c.name, scopeLabel: label, clientId: c.id, before: show ? show(c[key]) : (c[key] ?? null), after: show ? show(value) : (value ?? null) });
    c[key] = value;
    touchedClients.add(c.id);
  };
  const setDeal = <K extends keyof ChannelDeal>(d: ChannelDeal, key: K, value: ChannelDeal[K], label: string, show?: (v: ChannelDeal[K]) => unknown) => {
    if ((d[key] ?? null) === (value ?? null)) return;
    log({ kind: "channel deal", action: "changed", subject: dealSubject(d), scopeLabel: label, clientId: d.clientId, before: show ? show(d[key]) : (d[key] ?? null), after: show ? show(value) : (value ?? null) });
    d[key] = value;
    touchedDeals.add(d.id);
  };
  const statusLabel = (s: PpcStatus | undefined) => PPC_STATUS_LABELS[s ?? "active"];

  const removeClient = (c: Client, reason: RemovedReason, mergedInto: string | null = null) => {
    if (c.removedInHubspotAt) return;
    c.removedInHubspotAt = now;
    c.removedReason = reason;
    c.mergedInto = mergedInto;
    touchedClients.add(c.id);
    log({ kind: "client", action: "removed", subject: c.name, scopeLabel: "Removed in HubSpot", clientId: c.id, before: statusLabel(c.ppcStatus), after: reason });
  };
  const removeDeal = (d: ChannelDeal, reason: RemovedReason) => {
    if (d.removedInHubspotAt) return;
    d.removedInHubspotAt = now;
    d.removedReason = reason;
    touchedDeals.add(d.id);
    log({ kind: "channel deal", action: "removed", subject: dealSubject(d), scopeLabel: "Removed in HubSpot", clientId: d.clientId, before: statusLabel(d.ppcStatus), after: reason });
  };

  // 1. Merges: the absorbed company's client follows the survivor.
  for (const co of snap.companies) {
    for (const oldId of mergedIds(co.properties[COMPANY_PROPS.mergedIds])) {
      if (oldId === co.id) continue;
      const absorbed = byCompany().get(oldId);
      if (!absorbed) continue;
      const survivor = byCompany().get(co.id);
      if (survivor && survivor.id !== absorbed.id) {
        removeClient(absorbed, "merged", survivor.id);
      } else {
        log({ kind: "client", action: "changed", subject: absorbed.name, scopeLabel: "HubSpot company (merged)", clientId: absorbed.id, before: oldId, after: co.id });
        absorbed.hubspotCompanyId = co.id;
        touchedClients.add(absorbed.id);
      }
    }
  }

  const seenDeals = new Set(snap.deals.map((d) => d.id));

  // 2. Companies HubSpot still has.
  const dealStatus = (d: HsDeal) => input.stages[text(d.properties[DEAL_PROPS.stage]) ?? ""] ?? null;
  // A deal counts when it is Closed won or Paused, or when the app already has it (then a
  // lost, cancelled or reopened deal is Ended).
  const counted = (d: HsDeal): PpcStatus | null => {
    const st = dealStatus(d);
    if (st === "active" || st === "paused") return st;
    return dealByHs.has(d.id) ? "ended" : null;
  };
  const rollUp = (statuses: PpcStatus[]): PpcStatus => (statuses.includes("active") ? "active" : statuses.includes("paused") ? "paused" : "ended");

  for (const co of snap.companies) {
    const own = snap.deals.filter((d) => d.companyId === co.id && counted(d) !== null);
    const p = co.properties;
    let client = byCompany().get(co.id);
    if (!client && own.length === 0) continue; // not a client
    const name = text(p[COMPANY_PROPS.name]) ?? `HubSpot company ${co.id}`;
    const total = parseMoney(p[COMPANY_PROPS.totalBudget]);
    const status = rollUp(own.map((d) => counted(d)!));
    if (!client) {
      client = {
        id: input.knownId?.("company", co.id) ?? input.newId(),
        name,
        sizeBand: null,
        channels: [],
        isTest: input.isTest,
        accountManager: null,
        totalBudget: total,
        currency: "AUD",
        hubspotCompanyId: co.id,
        ppcStatus: status,
        muteUntil: null,
        removedInHubspotAt: null,
        removedReason: null,
        mergedInto: null,
      };
      clients.set(client.id, client);
      touchedClients.add(client.id);
      newClients.add(client.id);
      const named = own.map((d) => parseChannel(d.properties[DEAL_PROPS.channel])).map((ch) => (ch ? CHANNEL_LABELS[ch] : "Needs setup"));
      log({ kind: "client", action: "changed", subject: name, scopeLabel: "New client from HubSpot", clientId: client.id, after: `${own.length} channel deal${own.length === 1 ? "" : "s"}: ${named.join(", ")}` });
    } else {
      if (client.removedInHubspotAt && own.length > 0) {
        log({ kind: "client", action: "changed", subject: client.name, scopeLabel: "Back in HubSpot", clientId: client.id, before: "Removed in HubSpot", after: statusLabel(status) });
        client.removedInHubspotAt = null;
        client.removedReason = null;
        client.mergedInto = null;
        touchedClients.add(client.id);
      }
      setClient(client, "name", name, "Name");
      setClient(client, "totalBudget", total, "Client Total Budget", money);
      setClient(client, "ppcStatus", status, "PPC Status", statusLabel);
    }

    for (const hd of own) {
      const dp = hd.properties;
      const next = {
        dealName: text(dp[DEAL_PROPS.name]) ?? `HubSpot deal ${hd.id}`,
        channel: parseChannel(dp[DEAL_PROPS.channel]),
        performanceChannel: text(dp[DEAL_PROPS.channel]),
        monthlyBudget: parseMoney(dp[DEAL_PROPS.budget]),
        ppcStatus: counted(hd)!,
        accountManager: ownerName(text(dp[DEAL_PROPS.accountManager])),
      };
      let deal = dealByHs.get(hd.id);
      if (!deal) {
        deal = { id: input.knownId?.("deal", hd.id) ?? input.newId(), clientId: client.id, hubspotDealId: hd.id, isTest: input.isTest, removedInHubspotAt: null, removedReason: null, ...next };
        deals.set(deal.id, deal);
        dealByHs.set(hd.id, deal);
        touchedDeals.add(deal.id);
        if (!changes.some((c) => c.clientId === client.id && c.scopeLabel === "New client from HubSpot")) {
          log({ kind: "channel deal", action: "changed", subject: dealSubject(deal), scopeLabel: "New channel deal from HubSpot", clientId: client.id, after: next.dealName });
        }
        continue;
      }
      if (deal.clientId !== client.id) {
        const from = clients.get(deal.clientId)?.name ?? null;
        deal.clientId = client.id;
        touchedDeals.add(deal.id);
        log({ kind: "channel deal", action: "changed", subject: dealSubject(deal), scopeLabel: "Client (company)", clientId: client.id, before: from, after: client.name });
      }
      if (deal.removedInHubspotAt) {
        log({ kind: "channel deal", action: "changed", subject: dealSubject(deal), scopeLabel: "Back in HubSpot", clientId: client.id, before: "Removed in HubSpot", after: statusLabel(next.ppcStatus) });
        deal.removedInHubspotAt = null;
        deal.removedReason = null;
        touchedDeals.add(deal.id);
      }
      setDeal(deal, "dealName", next.dealName, "Deal name");
      setDeal(deal, "performanceChannel", next.performanceChannel, "Performance Channel");
      setDeal(deal, "channel", next.channel, "Channel", (v) => (v ? CHANNEL_LABELS[v] : "Needs setup"));
      setDeal(deal, "monthlyBudget", next.monthlyBudget, "Client Channel Budget", money);
      setDeal(deal, "ppcStatus", next.ppcStatus, "PPC Status", statusLabel);
      setDeal(deal, "accountManager", next.accountManager, "Account Manager");
    }
  }

  // 3. Companies HubSpot no longer has.
  for (const id of snap.missingCompanyIds) {
    const c = byCompany().get(id);
    if (!c) continue;
    removeClient(c, "company_deleted");
    for (const d of deals.values()) if (d.clientId === c.id && !d.removedInHubspotAt) removeDeal(d, "company_deleted");
  }

  // 4. Deals that left: in scope but not in the pipeline any more.
  const scopeCompanies = snap.scope === "all" ? null : new Set(snap.scope.companyIds);
  for (const d of deals.values()) {
    if (d.removedInHubspotAt || !d.hubspotDealId || seenDeals.has(d.hubspotDealId)) continue;
    const c = clients.get(d.clientId);
    const inScope = scopeCompanies === null || (c?.hubspotCompanyId && scopeCompanies.has(c.hubspotCompanyId)) || snap.goneDealIds.includes(d.hubspotDealId);
    if (!inScope) continue;
    removeDeal(d, snap.goneDealIds.includes(d.hubspotDealId) ? "deleted" : "left_pipeline");
  }

  // 5. Each touched client's channels and AM, from its live deals.
  const companyProps = new Map(snap.companies.map((co) => [co.id, co.properties]));
  for (const d of deals.values()) if (touchedDeals.has(d.id)) touchedClients.add(d.clientId);
  for (const c of clients.values()) {
    const inSnap = c.hubspotCompanyId ? companyProps.get(c.hubspotCompanyId) : undefined;
    if (!touchedClients.has(c.id) && !inSnap) continue;
    const own = [...deals.values()].filter((d) => d.clientId === c.id && !d.removedInHubspotAt);
    const channels = [...new Set(own.flatMap((d) => (d.channel ? [d.channel] : [])))];
    if (channels.join() !== c.channels.join()) {
      c.channels = channels;
      touchedClients.add(c.id);
    }
    let am: string | null;
    if (input.amFromCompanyOwner) {
      if (!inSnap) continue;
      am = ownerName(text(inSnap[COMPANY_PROPS.owner]));
    } else {
      const ranked = [...own].sort((a, b) => Number(b.ppcStatus === "active") - Number(a.ppcStatus === "active") || (b.monthlyBudget ?? 0) - (a.monthlyBudget ?? 0));
      am = ranked.find((d) => d.accountManager)?.accountManager ?? c.accountManager ?? null;
    }
    if (newClients.has(c.id)) c.accountManager = am; // part of "New client from HubSpot"
    else setClient(c, "accountManager", am, "Account Manager");
  }

  return {
    clients: [...clients.values()].filter((c) => touchedClients.has(c.id)),
    deals: [...deals.values()].filter((d) => touchedDeals.has(d.id)),
    changes,
  };
}
