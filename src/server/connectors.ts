import type { Outbound, OutboundResult } from "./outbound/http";
import { env } from "@/lib/env";
import type { RouterAlert } from "@/lib/alert-router";

// Thin clients for the connected tools and the shared alert router. They only build requests: the HTTP
// layer (outbound/http.ts) decides whether a call is real or answered by a saved
// fake, adds credentials, and logs it. Nothing here ever writes to an ad platform:
// Windsor is read-only (SOW D1, boundary 9).

type Who = { actorId?: string | null };

export const windsor = {
  /** One call per connector, filtered to the given accounts (never the `all` endpoint). */
  fetch(
    outbound: Outbound,
    q: { connector: string; accounts: string[]; dateFrom: string; dateTo: string; fields?: string[]; fakeVariant?: string; level?: string; /** Ticket #20: skip Windsor's cache (Standard plan or higher; 403 plan_not_allowed below it). */ forceRefresh?: boolean; purpose?: string },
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
    if (q.forceRefresh) u.searchParams.set("force_refresh", "true");
    return outbound.call(
      { service: "windsor", method: "GET", url: u.toString(), purpose: q.purpose ?? `Windsor load: ${q.connector}${q.level ? `, ${q.level.replace("_", " ")} level` : ""}, ${q.accounts.length} account(s), ${q.dateFrom} to ${q.dateTo}`, fakeVariant: q.fakeVariant },
      who,
    );
  },
  /**
   * The ad accounts connected in Windsor for one connector (ds-accounts; ticket #8).
   * One call per connector, never `datasource=all`. Read only.
   */
  accounts(outbound: Outbound, q: { connector: string; fakeVariant?: string }, who: Who = {}): Promise<OutboundResult> {
    const u = new URL("https://onboard.windsor.ai/api/common/ds-accounts");
    u.searchParams.set("datasource", q.connector);
    return outbound.call({ service: "windsor", method: "GET", url: u.toString(), purpose: `Windsor account list: ${q.connector}`, fakeVariant: q.fakeVariant }, who);
  },
};

const HS = "https://api.hubapi.com";

export const hubspot = {
  /** One page of the Performance Pipeline's deals (search, 100 at a time). */
  searchPipelineDeals: (outbound: Outbound, q: { pipelineId: string; properties: string[]; after?: string }, who: Who = {}) =>
    outbound.call(
      {
        service: "hubspot",
        method: "POST",
        url: `${HS}/crm/v3/objects/deals/search`,
        body: {
          filterGroups: [{ filters: [{ propertyName: "pipeline", operator: "EQ", value: q.pipelineId }] }],
          properties: q.properties,
          limit: 100,
          ...(q.after ? { after: q.after } : {}),
        },
        purpose: "HubSpot check: read Performance Pipeline deals",
      },
      who,
    ),
  /** Which company each deal belongs to (up to 100 deals a call). */
  dealCompanies: (outbound: Outbound, dealIds: string[], who: Who = {}) =>
    outbound.call(
      {
        service: "hubspot",
        method: "POST",
        url: `${HS}/crm/v4/associations/deals/companies/batch/read`,
        body: { inputs: dealIds.map((id) => ({ id })) },
        purpose: `HubSpot check: companies of ${dealIds.length} deal(s)`,
      },
      who,
    ),
  /** Read companies or deals by id (up to 100 a call). Ids HubSpot no longer has are left out of the answer. */
  batchRead: (outbound: Outbound, q: { object: "companies" | "deals"; ids: string[]; properties: string[] }, who: Who = {}) =>
    outbound.call(
      {
        service: "hubspot",
        method: "POST",
        url: `${HS}/crm/v3/objects/${q.object}/batch/read`,
        body: { inputs: q.ids.map((id) => ({ id })), properties: q.properties },
        purpose: `HubSpot: read ${q.ids.length} ${q.object === "companies" ? "compan" + (q.ids.length === 1 ? "y" : "ies") : "deal" + (q.ids.length === 1 ? "" : "s")}`,
      },
      who,
    ),
  /** One company or deal with its associations. 404 when it was deleted. */
  getObject: (outbound: Outbound, q: { object: "companies" | "deals"; id: string; properties: string[] }, who: Who = {}) => {
    const u = new URL(`${HS}/crm/v3/objects/${q.object}/${q.id}`);
    u.searchParams.set("properties", q.properties.join(","));
    u.searchParams.set("associations", q.object === "companies" ? "deals" : "companies");
    return outbound.call({ service: "hubspot", method: "GET", url: u.toString(), purpose: `HubSpot: read ${q.object === "companies" ? "company" : "deal"} ${q.id}` }, who);
  },
  /** The Performance Pipeline and its stages: the deal stage is the status (stageStatuses). */
  getPipeline: (outbound: Outbound, id: string, who: Who = {}) =>
    outbound.call({ service: "hubspot", method: "GET", url: `${HS}/crm/v3/pipelines/deals/${id}`, purpose: "HubSpot: read the Performance Pipeline's stages" }, who),
  /** An owner's name, for the AM when HubSpot gives an owner id. */
  getOwner: (outbound: Outbound, id: string, who: Who = {}) =>
    outbound.call({ service: "hubspot", method: "GET", url: `${HS}/crm/v3/owners/${id}`, purpose: `HubSpot: read owner ${id}` }, who),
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
  /** Write a company's Client Total Budget back to HubSpot (the other budget field the app may write). */
  saveClientTotal: (outbound: Outbound, q: { companyId: string; name: string; amount: number }, who: Who = {}) =>
    outbound.call(
      {
        service: "hubspot",
        method: "PATCH",
        url: `${HS}/crm/v3/objects/companies/${q.companyId}`,
        body: { properties: { client_total_budget: q.amount.toFixed(2) } },
        purpose: `Budget save: ${q.name} Client Total Budget to $${q.amount.toLocaleString("en-AU")}`,
      },
      who,
    ),
};

export const slack = {
  /**
   * Ticket #20: answer a slash command later, through the response_url Slack gave with it (good for
   * 30 minutes, up to 5 replies). Only the person who typed the command sees it.
   */
  commandReply: (outbound: Outbound, q: { responseUrl: string; text: string; purpose: string; realSlack?: boolean }, who: Who = {}) =>
    outbound.call({ service: "slack", method: "POST", url: q.responseUrl, body: { response_type: "ephemeral", replace_original: false, text: q.text }, purpose: q.purpose, ...(q.realSlack ? { realSlackReply: true } : {}) }, who),
  postMessage: (outbound: Outbound, q: { channel: string; text: string; purpose: string; threadTs?: string }, who: Who = {}) =>
    outbound.call(
      {
        service: "slack",
        method: "POST",
        url: "https://slack.com/api/chat.postMessage",
        body: { channel: q.channel, text: q.text, ...(q.threadTs ? { thread_ts: q.threadTs } : {}) },
        purpose: q.purpose,
      },
      who,
    ),
};

/** Aperitif's shared alert router (ticket #11): every alert goes out through it. */
export const router = {
  send: (outbound: Outbound, a: RouterAlert, q: { purpose: string }, who: Who = {}) =>
    outbound.call({ service: "router", method: "POST", url: `${env.alertRouterUrl()}/v1/alerts`, body: a, purpose: q.purpose }, who),
  /** A plain message (the 9:00 summary, or an AM's reply in its thread, ticket #12). The router picks the channel: #ppc-pacing, or #ppc-pacing-test when test is true. */
  message: (outbound: Outbound, q: { text: string; test: boolean; threadTs?: string; purpose: string }, who: Who = {}) =>
    outbound.call(
      {
        service: "router",
        method: "POST",
        url: `${env.alertRouterUrl()}/v1/messages`,
        body: { text: q.text, test: q.test, ...(q.threadTs ? { threadTs: q.threadTs } : {}) },
        purpose: q.purpose,
      },
      who,
    ),
  /** A private message to people by Slack user ID (escalations, issue 61). In test mode the router posts it to the test channel instead. */
  dm: (outbound: Outbound, q: { users: string[]; text: string; test: boolean; purpose: string }, who: Who = {}) =>
    outbound.call({ service: "router", method: "POST", url: `${env.alertRouterUrl()}/v1/dm`, body: { users: q.users, text: q.text, test: q.test }, purpose: q.purpose }, who),
  close: (outbound: Outbound, q: { ref: string; test: boolean; reason: string | null; quiet?: boolean }, who: Who = {}) =>
    outbound.call(
      { service: "router", method: "POST", url: `${env.alertRouterUrl()}/v1/alerts/close`, body: q, purpose: `Close alert ${q.ref} on the alert router` },
      who,
    ),
};

/**
 * The Claude maintenance task (ticket #24): fired only when a check finds something, with
 * the build, run type and findings as its text. The task treats that text as data and
 * follows maintenance/procedures/scheduled-runs.md.
 */
export const claudeTask = {
  fire: (outbound: Outbound, text: string, q: { purpose: string }, who: Who = {}) =>
    outbound.call({ service: "claude", method: "POST", url: env.claudeTaskFireUrl(), body: { text }, purpose: q.purpose }, who),
};

/** Sentry's issues API (read only): this project's issues first seen in the last 24 hours. */
export const sentryApi = {
  newIssues: (outbound: Outbound, q: { org: string; project: string }, who: Who = {}) =>
    outbound.call(
      {
        service: "sentry",
        method: "GET",
        url: `https://sentry.io/api/0/projects/${encodeURIComponent(q.org)}/${encodeURIComponent(q.project)}/issues/?query=${encodeURIComponent("is:unresolved firstSeen:-24h")}&statsPeriod=24h`,
        purpose: "Daily checks: new Sentry issues in the last 24 hours",
      },
      who,
    ),
};
