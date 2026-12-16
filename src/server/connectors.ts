import type { Outbound, OutboundResult } from "./outbound/http";

// Thin clients for the three connected tools. They only build requests: the HTTP
// layer (outbound/http.ts) decides whether a call is real or answered by a saved
// fake, adds credentials, and logs it. Nothing here ever writes to an ad platform:
// Windsor is read-only (SOW D1, boundary 9).

type Who = { actorId?: string | null };

export const windsor = {
  /** One call per connector, filtered to the given accounts (never the `all` endpoint). */
  fetch(
    outbound: Outbound,
    q: { connector: string; accounts: string[]; dateFrom: string; dateTo: string; fields?: string[]; fakeVariant?: string; level?: string },
    who: Who = {},
  ): Promise<OutboundResult> {
    const u = new URL(`https://connectors.windsor.ai/${q.connector}`);
    u.searchParams.set("date_from", q.dateFrom);
    u.searchParams.set("date_to", q.dateTo);
    u.searchParams.set(
      "fields",
      (q.fields ?? ["date", "account_id", "account_name", "campaign", "currency", "spend", "impressions", "clicks", "conversions"]).join(","),
    );
    u.searchParams.set("select_accounts", q.accounts.join(","));
    return outbound.call(
      { service: "windsor", method: "GET", url: u.toString(), purpose: `Windsor load: ${q.connector}${q.level ? `, ${q.level.replace("_", " ")} level` : ""}, ${q.accounts.length} account(s), ${q.dateFrom} to ${q.dateTo}`, fakeVariant: q.fakeVariant },
      who,
    );
  },
};

export const hubspot = {
  listCompanies: (outbound: Outbound, who: Who = {}) =>
    outbound.call({ service: "hubspot", method: "GET", url: "https://api.hubapi.com/crm/v3/objects/companies", purpose: "Read HubSpot companies" }, who),
  listDeals: (outbound: Outbound, who: Who = {}) =>
    outbound.call({ service: "hubspot", method: "GET", url: "https://api.hubapi.com/crm/v3/objects/deals", purpose: "Read HubSpot deals" }, who),
  /** Write a channel deal's Client Channel Budget back to HubSpot (one of the two budget fields the app may write). */
  saveChannelBudget: (outbound: Outbound, q: { dealId: string; dealName: string; amount: number }, who: Who = {}) =>
    outbound.call(
      {
        service: "hubspot",
        method: "PATCH",
        url: `https://api.hubapi.com/crm/v3/objects/deals/${q.dealId}`,
        body: { properties: { client_channel_budget: q.amount.toFixed(2) } },
        purpose: `Budget save: ${q.dealName} to $${q.amount.toLocaleString("en-AU")}`,
      },
      who,
    ),
};

export const slack = {
  postMessage: (outbound: Outbound, q: { channel: string; text: string; purpose: string }, who: Who = {}) =>
    outbound.call(
      { service: "slack", method: "POST", url: "https://slack.com/api/chat.postMessage", body: { channel: q.channel, text: q.text }, purpose: q.purpose },
      who,
    ),
};
