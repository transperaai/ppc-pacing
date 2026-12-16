import { fakeHubspotAnswer, fakeHubspotWrite, type PortalObject } from "@/lib/test-mode/fake-hubspot";
import { fakeWindsorAccountList, fakeWindsorResponse, type FakeWindsorVariant } from "@/lib/test-mode/fake-windsor";
import type { FakeAnswer, OutboundRequest } from "./http";

// The saved fake responses per connected tool (A8). Each request the connectors
// can make has an answer here; anything else gets none, and the HTTP layer refuses it.

let slackTs = 0;

export type ConnectedLater = { connector: string; accountId: string; accountName: string };

/**
 * `portal`: the fake HubSpot portal as it is now (test mode keeps it in the database).
 * `windsorConnected`: accounts "connected in Windsor" on System health since the seed.
 */
export function fakeResponse(req: OutboundRequest, portal: PortalObject[] = [], windsorConnected: ConnectedLater[] = []): FakeAnswer | null {
  const u = new URL(req.url);
  const path = u.pathname;

  // Windsor's account list (ticket #8): one call per connector.
  if (req.service === "windsor" && req.method === "GET" && u.hostname === "onboard.windsor.ai" && path === "/api/common/ds-accounts") {
    if (req.fakeVariant === "connection_failed") return { status: 503, body: { error: "Service unavailable" } };
    return { status: 200, body: fakeWindsorAccountList(u.searchParams.get("datasource") ?? "", windsorConnected) };
  }

  if (req.service === "windsor" && req.method === "GET") {
    const connector = path.replace(/^\//, "");
    const accounts = u.searchParams.get("select_accounts");
    const fields = u.searchParams.get("fields");
    if (req.fakeVariant === "connection_failed") return { status: 503, body: { error: "Service unavailable" } };
    if (req.fakeVariant === "rate_limited") return { status: 429, body: { error: "retry_later", message: "Too many requests, retry later" } };
    const body = fakeWindsorResponse(
      connector,
      {
        dateFrom: u.searchParams.get("date_from") ?? "2026-12-01",
        dateTo: u.searchParams.get("date_to") ?? "2026-12-14",
        accounts: accounts ? accounts.split(",") : null,
        fields: fields ? fields.split(",") : null,
      },
      (req.fakeVariant as FakeWindsorVariant | undefined) ?? "normal",
    );
    return { status: 200, body };
  }

  if (req.service === "hubspot") return fakeHubspotAnswer(portal, req);

  if (req.service === "slack" && req.method === "POST" && path === "/api/chat.postMessage") {
    const b = (req.body ?? {}) as { channel?: string; text?: string };
    const ts = `${Math.floor(Date.now() / 1000)}.${String(++slackTs % 1_000_000).padStart(6, "0")}`;
    return { status: 200, body: { ok: true, channel: b.channel ?? "", ts, message: { type: "message", text: b.text ?? "", ts } } };
  }

  return null;
}

/**
 * The fake answer, with the fake HubSpot portal kept up to date: a write the app makes in
 * test mode (an Edit budget save) is stored in the portal, so reading it back shows it,
 * exactly as HubSpot would.
 */
export async function answerFake(
  req: OutboundRequest,
  stores: { portal: { list(): Promise<PortalObject[]>; save(o: PortalObject[]): Promise<void> }; windsorConnected: () => Promise<ConnectedLater[]> },
): Promise<FakeAnswer | null> {
  if (req.service === "hubspot" && req.method === "PATCH") {
    const w = fakeHubspotWrite(await stores.portal.list(), req);
    if (w.saved) await stores.portal.save([w.saved]);
    return w.answer;
  }
  return fakeResponse(req, req.service === "hubspot" ? await stores.portal.list() : [], req.url.includes("/ds-accounts") ? await stores.windsorConnected() : []);
}
