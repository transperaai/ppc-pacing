import { fakeHubspotAnswer, fakeHubspotWrite, type PortalObject } from "@/lib/test-mode/fake-hubspot";
import { fakeWindsorAccountList, fakeWindsorResponse, type FakeWindsorVariant } from "@/lib/test-mode/fake-windsor";
import { fakeRouterAnswer, type EarlierRouterCall, type RouterAlert } from "@/lib/alert-router";
import type { FakeAnswer, OutboundCall, OutboundRequest } from "./http";
import { AI_WRONG_FIGURE, fakeAiCompletion } from "@/lib/test-mode/fake-ai";

// The saved fake responses per connected tool (A8). Each request the connectors
// can make has an answer here; anything else gets none, and the HTTP layer refuses it.

let slackTs = 0;
/** The router's channels for this build (aperitif-shared-services wrangler.toml BUILDS). */
export const ROUTER_CHANNEL = "#ppc-pacing";
export const ROUTER_TEST_CHANNEL = "#ppc-pacing-test";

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
    // Ticket #20: /pacing refresh reads today so far ("so_far:<share of the day gone>"), or Windsor's plan refuses force_refresh.
    if (req.fakeVariant === "plan_not_allowed" && u.searchParams.get("force_refresh")) return { status: 403, body: { error: "force_refresh is not available on your plan.", code: "plan_not_allowed", reason: "refresh" } };
    const soFar = req.fakeVariant?.startsWith("so_far:") ? Number(req.fakeVariant.slice("so_far:".length)) : null;
    if (soFar !== null) {
      const full = fakeWindsorResponse(connector, { dateFrom: u.searchParams.get("date_from") ?? "2026-12-15", dateTo: u.searchParams.get("date_to") ?? "2026-12-15", accounts: accounts ? accounts.split(",") : null, fields: fields ? fields.split(",") : null });
      return { status: 200, body: { data: (full.data as Record<string, unknown>[]).map((r) => (typeof r.spend === "number" ? { ...r, spend: Math.round(r.spend * soFar * 100) / 100 } : r)) } };
    }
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

  // Ticket #20: a slash command's reply through its response_url.
  if (req.service === "slack" && req.method === "POST" && u.hostname === "hooks.slack.com") return { status: 200, body: "ok" };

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
/**
 * The alert router in test mode (ticket #11): answers as the real router would, from the
 * app's own log of earlier test-mode router calls. A repeat inside the dedupe window is
 * counted ("duplicate"), not posted; the answer carries the four lines it would post.
 */
export function fakeRouter(req: OutboundRequest, earlierCalls: OutboundCall[], now: string): FakeAnswer | null {
  const path = new URL(req.url).pathname;
  if (req.method === "POST" && path === "/v1/messages") {
    // As the router: a plain message to the build's channel, or its test channel.
    const m = (req.body ?? {}) as { test?: boolean };
    const ts = `${Math.floor(Date.now() / 1000)}.${String(++slackTs % 1_000_000).padStart(6, "0")}`;
    return { status: 201, body: { ok: true, ts, channel: m.test ? ROUTER_TEST_CHANNEL : ROUTER_CHANNEL } };
  }
  if (req.method === "POST" && path === "/v1/dm") {
    // As the router: in test mode a private message goes to the test channel instead (issue 61).
    const m = (req.body ?? {}) as { users?: string[] };
    return { status: 201, body: { ok: true, sent: (m.users ?? []).map((user) => ({ user, ok: true })) } };
  }
  const body = (req.body ?? {}) as Partial<RouterAlert> & { reason?: string | null };
  const ref = body.ref ?? "";
  const mine = earlierCalls.filter((c) => c.service === "router" && c.status !== null && (c.requestBody as { ref?: string } | null)?.ref === ref);
  if (req.method === "POST" && path === "/v1/alerts") {
    const earlier: EarlierRouterCall[] = mine.map((c) => ({
      at: c.at,
      ref,
      closed: c.url.endsWith("/close"),
      posted: (c.responseBody as { status?: string } | null)?.status === "posted",
    }));
    return { status: 201, body: fakeRouterAnswer(body as RouterAlert, earlier, now) };
  }
  if (req.method === "POST" && path === "/v1/alerts/close") {
    const sent = mine.find((c) => !c.url.endsWith("/close"));
    if (!sent) return { status: 404, body: { error: `No alert ${ref}.` } };
    return { status: 200, body: { ref, status: "closed", closedAt: now } };
  }
  return null;
}

/** Test fault: the fake HubSpot refuses every call, as if the app's token had been revoked. */
export const HUBSPOT_DOWN = "hubspot_down";

/** OpenRouter's management API (ticket #23): the cut-off disables the app's AI key, and switching back on enables it. */
export function fakeOpenRouter(req: OutboundRequest): FakeAnswer | null {
  const u = new URL(req.url);
  const m = /^\/api\/v1\/keys\/([^/]+)$/.exec(u.pathname);
  if (req.method !== "PATCH" || !m) return null;
  const disabled = Boolean((req.body as { disabled?: boolean } | null)?.disabled);
  return { status: 200, body: { data: { hash: m[1], name: "ppc-pacing (test)", disabled } } };
}

/**
 * The Claude maintenance task's /fire endpoint in test mode (ticket #24): answers as the
 * real one does, with a made-up session, so nothing is fired and no AI is used.
 */
export function fakeClaudeTask(req: OutboundRequest, now: string): FakeAnswer | null {
  if (req.method !== "POST" || !new URL(req.url).pathname.endsWith("/fire")) return null;
  const id = `session_test${new Date(now).getTime().toString(36)}`;
  return { status: 200, body: { type: "routine_fire", claude_code_session_id: id, claude_code_session_url: `https://claude.ai/code/${id}` } };
}

/** Sentry's issues API in test mode: no new issues (the test world's errors aren't in Sentry). */
export function fakeSentry(req: OutboundRequest): FakeAnswer | null {
  if (req.method !== "GET" || !/\/api\/0\/projects\/[^/]+\/[^/]+\/issues\/$/.test(new URL(req.url).pathname)) return null;
  return { status: 200, body: [] };
}

export async function answerFake(
  req: OutboundRequest,
  stores: {
    portal: { list(): Promise<PortalObject[]>; save(o: PortalObject[]): Promise<void> };
    windsorConnected: () => Promise<ConnectedLater[]>;
    /** Test-mode router calls so far, newest first (for the fake router's dedupe). */
    routerCalls?: () => Promise<OutboundCall[]>;
    now?: () => string;
    /** Test faults switched on from System health → Health checks (ticket #23), e.g. "hubspot_down". */
    faults?: () => Promise<string[]>;
  },
): Promise<FakeAnswer | null> {
  if (req.service === "hubspot" && stores.faults && (await stores.faults()).includes(HUBSPOT_DOWN))
    return { status: 401, body: { status: "error", category: "INVALID_AUTHENTICATION", message: "Authentication credentials not found (test: HubSpot refusing the app's token)." } };
  if (req.service === "openrouter") return fakeOpenRouter(req);
  // Ticket #21: the AI itself, answered by the test-mode stand-in model (nothing is spent).
  if (req.service === "ai") {
    if (req.method !== "POST" || !new URL(req.url).pathname.endsWith("/chat/completions")) return null;
    const wrongFigure = stores.faults ? (await stores.faults()).includes(AI_WRONG_FIGURE) : false;
    return { status: 200, body: fakeAiCompletion((req.body ?? {}) as Parameters<typeof fakeAiCompletion>[0], { wrongFigure }) };
  }
  if (req.service === "claude") return fakeClaudeTask(req, stores.now ? stores.now() : new Date().toISOString());
  if (req.service === "sentry") return fakeSentry(req);
  if (req.service === "router") return fakeRouter(req, stores.routerCalls ? await stores.routerCalls() : [], stores.now ? stores.now() : new Date().toISOString());
  if (req.service === "hubspot" && req.method === "PATCH") {
    const w = fakeHubspotWrite(await stores.portal.list(), req);
    if (w.saved) await stores.portal.save([w.saved]);
    return w.answer;
  }
  return fakeResponse(req, req.service === "hubspot" ? await stores.portal.list() : [], req.url.includes("/ds-accounts") ? await stores.windsorConnected() : []);
}
