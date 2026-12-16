import { fakeHubspotCompanies, fakeHubspotDealUpdate, fakeHubspotDeals } from "@/lib/test-mode/fake-hubspot";
import { fakeWindsorResponse, type FakeWindsorVariant } from "@/lib/test-mode/fake-windsor";
import type { FakeAnswer, OutboundRequest } from "./http";

// The saved fake responses per connected tool (A8). Each request the connectors
// can make has an answer here; anything else gets none, and the HTTP layer refuses it.

let slackTs = 0;

export function fakeResponse(req: OutboundRequest): FakeAnswer | null {
  const u = new URL(req.url);
  const path = u.pathname;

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

  if (req.service === "hubspot") {
    if (req.method === "GET" && path === "/crm/v3/objects/companies") return { status: 200, body: fakeHubspotCompanies() };
    if (req.method === "GET" && path === "/crm/v3/objects/deals") return { status: 200, body: fakeHubspotDeals() };
    const deal = path.match(/^\/crm\/v3\/objects\/deals\/(\d+)$/);
    if (deal && req.method === "PATCH") {
      const props = ((req.body as { properties?: Record<string, unknown> } | undefined)?.properties ?? {}) as Record<string, unknown>;
      return fakeHubspotDealUpdate(deal[1], props);
    }
    return null;
  }

  if (req.service === "slack" && req.method === "POST" && path === "/api/chat.postMessage") {
    const b = (req.body ?? {}) as { channel?: string; text?: string };
    const ts = `${Math.floor(Date.now() / 1000)}.${String(++slackTs % 1_000_000).padStart(6, "0")}`;
    return { status: 200, body: { ok: true, channel: b.channel ?? "", ts, message: { type: "message", text: b.text ?? "", ts } } };
  }

  return null;
}
