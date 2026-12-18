// The one door out of the app to HubSpot, Windsor, Slack, Aperitif's alert router and OpenRouter (its management API, and the AI itself: "ai") (F-29, maintenance kit A8).
// Every connector calls these services through here and nowhere else. In test mode
// the real network is never touched (one exception: the answer to a slash command that
// real Slack sent, see realSlackReply): each call is answered from the saved fake
// responses and logged as fake. A call with no saved fake fails loudly rather than
// fall through to the real service. Live calls get their credentials added here, so
// no connector handles a key and no key reaches the log.

export const SERVICES = ["hubspot", "windsor", "slack", "router", "openrouter", "claude", "sentry", "ai"] as const;
export type Service = (typeof SERVICES)[number];

export const SERVICE_LABELS: Record<Service, string> = { hubspot: "HubSpot", windsor: "Windsor", slack: "Slack", router: "Alert router", openrouter: "OpenRouter", claude: "Claude maintenance task", sentry: "Sentry", ai: "AI (OpenRouter)" };

export type OutboundRequest = {
  service: Service;
  method: "GET" | "POST" | "PATCH";
  url: string;
  body?: unknown;
  /** What the app was doing, in plain words, for the HTTP log. */
  purpose: string;
  /** Test mode only: which saved fake to answer with (e.g. Windsor "empty"). Ignored live. */
  fakeVariant?: string;
  /**
   * A reply to a slash command that real Slack sent and signed (ticket #20/#21): it goes to Slack
   * even in test mode, so the person who typed the command sees the answer. It needs no key, and
   * only reaches Slack's one-off response_url for that command. Logged as a real call.
   */
  realSlackReply?: boolean;
  /** Live only: give up after this long (the AI's calls, so a hung call can't outlast the question's time limit). */
  timeoutMs?: number;
};

export type FakeAnswer = { status: number; body: unknown };

export type OutboundCall = {
  id: number;
  at: string;
  service: Service;
  method: string;
  url: string;
  purpose: string;
  requestBody: unknown;
  status: number | null;
  responseBody: unknown;
  /** true: answered from a saved fake response; nothing left the app. */
  fake: boolean;
  testMode: boolean;
  error: string | null;
  replayOf: number | null;
  actorId: string | null;
};

export type NewOutboundCall = Omit<OutboundCall, "id" | "at">;

export interface OutboundLog {
  write(call: NewOutboundCall): Promise<OutboundCall>;
  get(id: number): Promise<OutboundCall | null>;
  list(filter?: { service?: Service; limit?: number; testMode?: boolean }): Promise<OutboundCall[]>;
  /** How many calls since a time, counted in the database (System health's capacity line). Stores without it fall back to list. */
  countSince?(filter: { service: Service; testMode: boolean; since: string }): Promise<number>;
}

export type OutboundResult = { status: number; body: unknown; call: OutboundCall };

export interface Outbound {
  call(req: OutboundRequest, opts?: { actorId?: string | null; replay?: OutboundCall }): Promise<OutboundResult>;
}

export class TestModeNoFake extends Error {
  constructor(req: OutboundRequest) {
    super(`Test mode has no saved ${SERVICE_LABELS[req.service]} response for ${req.method} ${pathOf(req.url)}. Nothing was sent.`);
  }
}

export const pathOf = (url: string) => {
  const u = new URL(url);
  return u.pathname;
};

/** Credentials and query strings never go in the log: keep the path and the non-secret parameters. */
export function loggableUrl(url: string): string {
  const u = new URL(url);
  for (const k of [...u.searchParams.keys()]) if (/key|token|secret/i.test(k)) u.searchParams.set(k, "[hidden]");
  return u.toString();
}

export type LiveCredentials = Partial<Record<Service, string | undefined>>;

const enc = new TextEncoder();

/**
 * The alert router's signature (aperitif-shared-services/src/auth.ts): HMAC-SHA256 of
 * "<timestamp>.<METHOD>.<path and query>.<body>" with this build's router secret.
 */
export async function routerSignature(secret: string, timestamp: string, method: string, url: string, body: string): Promise<string> {
  const u = new URL(url);
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(`${timestamp}.${method}.${u.pathname}${u.search}.${body}`));
  return `v1=${[...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}

export const ROUTER_BUILD_HEADER = "ppc-pacing";

/** The beta header the Claude scheduled task's /fire endpoint ships under (code.claude.com/docs/en/routines). */
export const CLAUDE_FIRE_BETA = "experimental-cc-routine-2026-04-01";

/** A slash command's response_url (ticket #20): Slack's own one-off address, which needs no token. */
export const isSlackResponseUrl = (url: string) => {
  const u = new URL(url);
  return u.protocol === "https:" && u.hostname === "hooks.slack.com" && u.pathname.startsWith("/commands/");
};

async function withCredentials(req: OutboundRequest, creds: LiveCredentials, body: string): Promise<{ url: string; headers: Record<string, string> }> {
  if (req.service === "slack" && isSlackResponseUrl(req.url)) return { url: req.url, headers: { "content-type": "application/json" } };
  const key = creds[req.service];
  if (!key) throw new Error(`${SERVICE_LABELS[req.service]} is not connected yet (no credentials set).`);
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (req.service === "router") {
    const timestamp = String(Math.floor(Date.now() / 1000));
    headers["x-aperitif-build"] = ROUTER_BUILD_HEADER;
    headers["x-aperitif-timestamp"] = timestamp;
    headers["x-aperitif-signature"] = await routerSignature(key, timestamp, req.method, req.url, body);
    return { url: req.url, headers };
  }
  if (req.service === "windsor") {
    const u = new URL(req.url);
    u.searchParams.set("api_key", key);
    return { url: u.toString(), headers };
  }
  headers.authorization = `Bearer ${key}`;
  if (req.service === "claude") {
    // The scheduled task's /fire endpoint (research preview) is under a dated beta header.
    headers["anthropic-beta"] = CLAUDE_FIRE_BETA;
    headers["anthropic-version"] = "2023-06-01";
  }
  return { url: req.url, headers };
}

export function createOutbound(o: {
  testMode: () => Promise<boolean>;
  /** The real network. Only reached when test mode is off. */
  fetch: typeof fetch;
  fakes: (req: OutboundRequest) => FakeAnswer | null | Promise<FakeAnswer | null>;
  log: OutboundLog;
  credentials: () => LiveCredentials;
}): Outbound {
  return {
    async call(req, opts = {}) {
      const testMode = await o.testMode();
      const base = {
        service: req.service,
        method: req.method,
        url: loggableUrl(req.url),
        purpose: opts.replay ? `Replay of call #${opts.replay.id}: ${req.purpose}` : req.purpose,
        requestBody: req.body ?? null,
        testMode,
        replayOf: opts.replay?.id ?? null,
        actorId: opts.actorId ?? null,
      };

      const realReply = testMode && !opts.replay && req.realSlackReply === true && req.service === "slack" && req.method === "POST" && isSlackResponseUrl(req.url);
      if (testMode && !realReply) {
        // A replay answers with exactly what was logged then; otherwise the saved fake.
        const answer = opts.replay
          ? { status: opts.replay.status ?? 200, body: opts.replay.responseBody }
          : await o.fakes(req);
        if (!answer) {
          const err = new TestModeNoFake(req);
          await o.log.write({ ...base, status: null, responseBody: null, fake: true, error: err.message });
          throw err;
        }
        const call = await o.log.write({ ...base, status: answer.status, responseBody: answer.body, fake: true, error: null });
        return { status: answer.status, body: answer.body, call };
      }

      if (opts.replay) throw new Error("Replays only run in test mode.");
      try {
        const sent = req.body === undefined ? undefined : JSON.stringify(req.body);
        const { url, headers } = await withCredentials(req, o.credentials(), sent ?? "");
        const res = await o.fetch(url, { method: req.method, headers, body: sent, ...(req.timeoutMs ? { signal: AbortSignal.timeout(req.timeoutMs) } : {}) });
        const text = await res.text();
        let body: unknown = text;
        try {
          body = JSON.parse(text);
        } catch {
          // Not JSON: keep the text.
        }
        const call = await o.log.write({ ...base, status: res.status, responseBody: body, fake: false, error: null });
        return { status: res.status, body, call };
      } catch (e) {
        await o.log.write({ ...base, status: null, responseBody: null, fake: false, error: e instanceof Error ? e.message : String(e) });
        throw e;
      }
    },
  };
}
