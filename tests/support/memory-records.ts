// In-memory stand-ins for ticket #2's records. They follow the same contracts as
// src/server/records-supabase.ts, including save_setting's rules: the value and its
// change-log row are written together, and a restore is a new row.
import { randomUUID } from "node:crypto";
import type { Channel, ChannelDeal, Client, PpcStatus, SizeBand } from "@/lib/clients";
import type { PortalObject } from "@/lib/test-mode/fake-hubspot";
import { TEST_MODE_KEY } from "@/lib/settings/catalogue";
import { resolveSetting } from "@/lib/settings/resolve";
import { targetKey, type StoredSetting } from "@/lib/settings/resolve";
import type { ChangeEntry, ChangeLog, ClientStore, DealStore, ErrorReport, ErrorReporter, HubspotSyncStore, Run, RunStore, SettingsStore, TestPortalStore, TestSeedStore } from "@/server/deps";
import type { OutboundCall, OutboundLog } from "@/server/outbound/http";

/**
 * Tests run in test mode unless they say otherwise (acceptance-criteria.md: "seeded
 * cases in test mode unless stated"), so the default here is on until a test saves
 * the Test mode setting.
 */
export function memoryRecords(opts: { testMode?: boolean } = {}) {
  const clients = new Map<string, Client>();
  const deals = new Map<string, ChannelDeal>();
  const calls: OutboundCall[] = [];
  const settings = new Map<string, StoredSetting>();
  const log: ChangeEntry[] = [];
  const runs: Run[] = [];
  const errors: { error: unknown; ctx: ErrorReport }[] = [];
  let tick = Date.parse("2026-12-15T00:00:00Z");

  const withRestoredBy = (e: ChangeEntry): ChangeEntry => ({ ...e, restoredById: log.find((r) => r.restoresId === e.id)?.id ?? null });

  const settingsStore: SettingsStore = {
    list: async () => [...settings.values()],
    save: async (s) => {
      if (!s.reason.trim()) throw new Error("reason required");
      const id = `${s.key}|${targetKey(s.target)}`;
      const before = settings.get(id)?.value ?? null;
      if (s.value === null) settings.delete(id);
      else settings.set(id, { key: s.key, target: s.target, value: s.value });
      const entry: ChangeEntry = {
        id: log.length + 1,
        at: new Date((tick += 60_000)).toISOString(),
        source: "app",
        actorId: s.actor.id,
        actorName: s.actor.name,
        kind: "setting",
        action: s.restoresId ? "restored" : s.value === null ? "removed" : "changed",
        subject: s.subject,
        scopeLabel: s.scopeLabel,
        clientId: s.clientId,
        before,
        after: s.value,
        reason: s.reason,
        settingKey: s.key,
        settingTarget: s.target,
        restoresId: s.restoresId ?? null,
        restoredById: null,
      };
      log.push(entry);
      return entry;
    },
  };

  const changeLog: ChangeLog = {
    list: async (f = {}) =>
      log
        .filter((e) => (!f.source || e.source === f.source) && (!f.clientIds || (e.clientId !== null && f.clientIds.includes(e.clientId))))
        .reverse()
        .map(withRestoredBy),
    get: async (id) => {
      const e = log.find((r) => r.id === id);
      return e ? withRestoredBy(e) : null;
    },
  };

  const testMode = async () =>
    [...settings.values()].some((s) => s.key === TEST_MODE_KEY)
      ? resolveSetting(TEST_MODE_KEY, [...settings.values()]).value === true
      : (opts.testMode ?? true);

  const clientStore: ClientStore = {
    list: async () => {
      const t = await testMode();
      return [...clients.values()].filter((c) => c.isTest === t).sort((a, b) => a.name.localeCompare(b.name));
    },
    get: async (id) => {
      const c = clients.get(id);
      return c && c.isTest === (await testMode()) ? c : null;
    },
  };

  const dealStore: DealStore = {
    list: async () => {
      const t = await testMode();
      return [...deals.values()].filter((d) => d.isTest === t);
    },
  };

  type ClientSeedRow = { id: string; name: string; size_band: SizeBand; channels: Channel[]; account_manager: string; total_budget: number; currency: string; hubspot_company_id: string; ppc_status: PpcStatus };
  type DealSeedRow = { id: string; client_id: string; hubspot_deal_id: string; deal_name: string; channel: Channel | null; monthly_budget: number | null; ppc_status: PpcStatus; account_manager: string; performance_channel: string };

  // Same rules as load_test_seed(): every test client goes (with its deals and client
  // settings), then the seed is written again with its fixed ids.
  const testSeed: TestSeedStore = {
    load: async (rows) => {
      for (const c of [...clients.values()].filter((c) => c.isTest)) {
        clients.delete(c.id);
        for (const [k, s] of settings) if ("clientId" in s.target && s.target.clientId === c.id) settings.delete(k);
      }
      for (const [k, d] of deals) if (d.isTest) deals.delete(k);
      for (const r of rows.clients as ClientSeedRow[]) {
        clients.set(r.id, {
          id: r.id,
          name: r.name,
          sizeBand: r.size_band,
          channels: [...r.channels],
          isTest: true,
          accountManager: r.account_manager,
          totalBudget: r.total_budget,
          currency: r.currency,
          hubspotCompanyId: r.hubspot_company_id,
          ppcStatus: r.ppc_status,
          muteUntil: null,
          removedInHubspotAt: null,
          removedReason: null,
          removalReportedAt: null,
          mergedInto: null,
        });
      }
      for (const r of rows.deals as DealSeedRow[]) {
        deals.set(r.id, {
          id: r.id,
          clientId: r.client_id,
          hubspotDealId: r.hubspot_deal_id,
          dealName: r.deal_name,
          channel: r.channel,
          monthlyBudget: r.monthly_budget,
          ppcStatus: r.ppc_status,
          isTest: true,
          accountManager: r.account_manager,
          performanceChannel: r.performance_channel,
          removedInHubspotAt: null,
          removedReason: null,
          removalReportedAt: null,
        });
      }
      return { clients: rows.clients.length, deals: rows.deals.length };
    },
    isLoaded: async () => [...deals.values()].some((d) => d.isTest),
  };

  const outboundLog: OutboundLog = {
    write: async (c) => {
      const call: OutboundCall = { ...c, id: calls.length + 1, at: new Date((tick += 1000)).toISOString() };
      calls.push(call);
      return call;
    },
    get: async (id) => calls.find((c) => c.id === id) ?? null,
    list: async (f = {}) =>
      [...calls]
        .reverse()
        .filter((c) => (!f.service || c.service === f.service) && (f.testMode === undefined || c.testMode === f.testMode))
        .slice(0, f.limit ?? 50),
  };

  const runStore: RunStore = {
    start: async (i) => {
      const run: Run = {
        id: runs.length + 1,
        job: i.job,
        startedAt: new Date().toISOString(),
        finishedAt: null,
        result: "running",
        recordCount: null,
        expectsRecords: i.expectsRecords,
        message: null,
        isTest: i.isTest,
      };
      runs.push(run);
      return run;
    },
    finish: async (id, i) => {
      const run = runs.find((r) => r.id === id)!;
      Object.assign(run, { ...i, finishedAt: new Date().toISOString() });
      return run;
    },
    list: async () => [...runs].reverse(),
  };

  // Same rules as apply_hubspot_sync() and set_client_mute(): rows and their log lines together.
  const nextLogId = () => log.length + 1;
  const hubspotSync: HubspotSyncStore = {
    apply: async (plan, reason) => {
      for (const c of plan.clients) {
        const was = clients.get(c.id);
        clients.set(c.id, { ...c, muteUntil: was?.muteUntil ?? null, removalReportedAt: c.removedInHubspotAt ? (was?.removalReportedAt ?? null) : null });
      }
      for (const d of plan.deals) {
        const was = deals.get(d.id);
        deals.set(d.id, { ...d, removalReportedAt: d.removedInHubspotAt ? (was?.removalReportedAt ?? null) : null });
      }
      for (const x of plan.changes) {
        log.push({
          id: nextLogId(),
          at: new Date((tick += 60_000)).toISOString(),
          source: "hubspot",
          actorId: null,
          actorName: "HubSpot",
          kind: x.kind,
          action: x.action,
          subject: x.subject,
          scopeLabel: x.scopeLabel,
          clientId: x.clientId,
          before: x.before ?? null,
          after: x.after ?? null,
          reason,
          settingKey: null,
          settingTarget: null,
          restoresId: null,
          restoredById: null,
        });
      }
    },
    setMute: async (m) => {
      if (!m.reason.trim()) throw new Error("reason required");
      const c = clients.get(m.clientId);
      if (!c) throw new Error("No such client");
      const before = c.muteUntil ?? null;
      clients.set(c.id, { ...c, muteUntil: m.until });
      const entry: ChangeEntry = {
        id: nextLogId(),
        at: new Date((tick += 60_000)).toISOString(),
        source: "app",
        actorId: m.actor.id,
        actorName: m.actor.name,
        kind: "client",
        action: m.until === null ? "removed" : "changed",
        subject: c.name,
        scopeLabel: "Mute alerts until",
        clientId: c.id,
        before,
        after: m.until,
        reason: m.reason,
        settingKey: null,
        settingTarget: null,
        restoresId: null,
        restoredById: null,
      };
      log.push(entry);
      return entry;
    },
    markRemovalsReported: async ({ clientIds, dealIds, at }) => {
      for (const id of clientIds) clients.set(id, { ...clients.get(id)!, removalReportedAt: at });
      for (const id of dealIds) deals.set(id, { ...deals.get(id)!, removalReportedAt: at });
    },
  };

  const portal = new Map<string, PortalObject>();
  const testPortal: TestPortalStore = {
    list: async () => [...portal.values()].map((o) => structuredClone(o)),
    save: async (objects) => {
      for (const o of objects) portal.set(`${o.type}:${o.id}`, structuredClone(o));
    },
    replace: async (objects) => {
      portal.clear();
      for (const o of objects) portal.set(`${o.type}:${o.id}`, structuredClone(o));
    },
  };

  const reporter: ErrorReporter = { report: (error, ctx) => void errors.push({ error, ctx }) };

  return {
    stores: { settingsStore, changeLog, clients: clientStore, deals: dealStore, runs: runStore, errors: reporter, testMode, outboundLog, testSeed, hubspotSync, testPortal },
    portal,
    log,
    calls,
    deals,
    clientsById: clients,
    runs,
    errors,
    addClient(c: { name: string; sizeBand: SizeBand | null; channels: Channel[]; isTest?: boolean }) {
      const client: Client = { id: randomUUID(), isTest: true, ...c };
      clients.set(client.id, client);
      return client;
    },
  };
}
