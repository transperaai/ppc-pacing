// In-memory stand-ins for the Supabase-backed stores. They follow the same
// UserStore / SignInLog / AuthAdmin contracts as src/server/supabase-deps.ts.
import { appendFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { expect } from "vitest";
import type { Role } from "@/lib/auth/permissions";
import type { AppUser, Deps, NewAppUser, SignInLogEntry, UserPatch } from "@/server/deps";
import { createOutbound } from "@/server/outbound/http";
import { answerFake } from "@/server/outbound/fakes";
import { memoryRecords } from "./memory-records";
import { memoryAi } from "./memory-ai";

export function memoryDeps(opts: { allowedDomains?: string[]; testMode?: boolean } = {}) {
  const rows = new Map<string, AppUser>();
  const signInLog: SignInLogEntry[] = [];
  const revokedSessions: string[] = [];
  const discardedAuthUsers: string[] = [];
  let current: { id: string; email: string } | null = null;
  const records = memoryRecords({ testMode: opts.testMode });
  const ai = memoryAi(records.stores.testMode, records.stores.now);
  /** Every request that tried to reach the real network. Test mode must leave this empty. */
  const network: { url: string; method: string }[] = [];
  const spyFetch = (async (url: string | URL | Request, init?: RequestInit) => {
    network.push({ url: String(url), method: init?.method ?? "GET" });
    return new Response(JSON.stringify({ ok: true, live: true }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;

  const users = {
    async findById(id: string) {
      return rows.get(id) ?? null;
    },
    async findByEmail(email: string) {
      return [...rows.values()].find((u) => u.email === email.toLowerCase()) ?? null;
    },
    async findByAuthUserId(authUserId: string) {
      return [...rows.values()].find((u) => u.authUserId === authUserId) ?? null;
    },
    async list() {
      return [...rows.values()];
    },
    async insert(u: NewAppUser) {
      if ([...rows.values()].some((r) => r.email === u.email.toLowerCase())) throw new Error("duplicate email");
      const row: AppUser = {
        id: randomUUID(),
        email: u.email.toLowerCase(),
        name: u.name ?? null,
        role: u.role,
        active: true,
        authUserId: u.authUserId ?? null,
        isAccountManager: false,
        isEscalationContact: false,
        slackUserId: null,
        invitedBy: u.invitedBy ?? null,
        createdAt: new Date().toISOString(),
      };
      rows.set(row.id, row);
      return row;
    },
    async update(id: string, patch: UserPatch) {
      const row = rows.get(id);
      if (!row) throw new Error("not found");
      const next = { ...row, ...patch };
      rows.set(id, next);
      return next;
    },
    async countActiveAdmins() {
      return [...rows.values()].filter((u) => u.active && u.role === "admin").length;
    },
  };

  const deps: Deps = {
    currentAuthUser: async () => current,
    users,
    signInLog: { write: async (e) => void signInLog.push(e) },
    authAdmin: {
      revokeSessions: async (id) => void revokedSessions.push(id),
      restoreAccess: async (id) => {
        const i = revokedSessions.indexOf(id);
        if (i >= 0) revokedSessions.splice(i, 1);
      },
      discardAuthUser: async (id) => void discardedAuthUsers.push(id),
    },
    settings: { allowedDomains: async () => opts.allowedDomains ?? ["aperitif.agency"] },
    ...records.stores,
    ai: ai.store,
    outbound: createOutbound({
      testMode: records.stores.testMode,
      fetch: spyFetch,
      fakes: (req) =>
        answerFake(req, {
          portal: records.stores.testPortal,
          windsorConnected: () => records.stores.testWindsor.list(),
          routerCalls: () => records.stores.outboundLog.list({ service: "router", testMode: true, limit: 200 }),
          now: () => records.stores.now().toISOString(),
          faults: async () => (await records.stores.systemState.get()).testFaults,
        }),
      log: process.env.SLACK_CAPTURE ? captureLog(records.stores.outboundLog) : records.stores.outboundLog,
      credentials: () => ({ hubspot: "test-hubspot-token", windsor: "test-windsor-key", slack: "test-slack-token", router: "test-router-secret", openrouter: "test-openrouter-management-key", claude: "test-claude-task-token", sentry: "test-sentry-token", ai: "test-openrouter-ai-key" }),
    }),
  };

  return {
    ...deps,
    signInLog: deps.signInLog,
    log: signInLog,
    revokedSessions,
    discardedAuthUsers,
    records,
    aiRecords: ai,
    network,
    /** Add a person who has signed in before (so has an auth user). */
    seed(u: { email: string; role: Role; active?: boolean }) {
      const id = randomUUID();
      const row: AppUser = {
        id,
        email: u.email,
        name: null,
        role: u.role,
        active: u.active ?? true,
        authUserId: `auth-${id}`,
        isAccountManager: false,
        isEscalationContact: false,
        slackUserId: null,
        invitedBy: null,
        createdAt: new Date().toISOString(),
      };
      rows.set(id, row);
      return row;
    },
    signInAs(u: AppUser) {
      current = { id: u.authUserId!, email: u.email };
    },
    signOut() {
      current = null;
    },
  };
}

// Slack message catalogue (scripts/slack-samples/README.md): with SLACK_CAPTURE set to a file
// path, every call to the alert router or Slack made by any test is appended to it as one JSON
// line, so the catalogue can show each message exactly as the code writes it.
function captureLog<T extends { write: (e: any) => Promise<any> }>(log: T): T {
  return new Proxy(log, {
    get(target, key) {
      const value = (target as any)[key];
      if (key !== "write") return typeof value === "function" ? value.bind(target) : value;
      return async (e: any) => {
        if (e.service === "router" || e.service === "slack") {
          const state = expect.getState();
          appendFileSync(process.env.SLACK_CAPTURE!, JSON.stringify({ test: state.currentTestName ?? "", file: state.testPath ?? "", purpose: e.purpose, url: e.url, req: e.requestBody, res: e.responseBody }) + "\n");
        }
        return target.write(e);
      };
    },
  }) as T;
}
