import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Channel, ChannelDeal, Client, PpcStatus, SizeBand } from "@/lib/clients";
import type { SettingValue } from "@/lib/settings/catalogue";
import { targetKey, type StoredSetting, type Target } from "@/lib/settings/resolve";
import type { ChangeEntry, ChangeLog, ClientStore, DealStore, Run, RunStore, SettingsStore, TestSeedStore } from "./deps";
import type { OutboundCall, OutboundLog } from "./outbound/http";

// Supabase adapters for ticket #2's records: clients, settings, change log, runs.

type Result<T> = { data: T | null; error: { message: string } | null };
function check<T>(res: Result<T>): T | null {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}
function checkOne<T>(res: Result<T>): T {
  const d = check(res);
  if (d === null) throw new Error("Expected a row");
  return d;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type ClientRow = {
  id: string;
  name: string;
  size_band: SizeBand | null;
  channels: string[];
  is_test: boolean;
  account_manager: string | null;
  total_budget: number | string | null;
  currency: string | null;
};
const num = (v: number | string | null) => (v === null ? null : Number(v));
const toClient = (r: ClientRow): Client => ({
  id: r.id,
  name: r.name,
  sizeBand: r.size_band,
  channels: r.channels as Channel[],
  isTest: r.is_test,
  accountManager: r.account_manager,
  totalBudget: num(r.total_budget),
  currency: r.currency,
});

/** Only the current world's clients: test ones in test mode, real ones otherwise. */
export function clientStore(db: SupabaseClient, testMode: () => Promise<boolean>): ClientStore {
  return {
    list: async () =>
      ((check(await db.from("clients").select("*").eq("is_test", await testMode()).order("name")) ?? []) as ClientRow[]).map(toClient),
    get: async (id) => {
      if (!UUID.test(id)) return null;
      const r = check(await db.from("clients").select("*").eq("id", id).eq("is_test", await testMode()).maybeSingle<ClientRow>());
      return r ? toClient(r) : null;
    },
  };
}

type DealRow = {
  id: string;
  client_id: string;
  hubspot_deal_id: string | null;
  deal_name: string;
  channel: string | null;
  monthly_budget: number | string | null;
  ppc_status: PpcStatus;
  is_test: boolean;
};

export function dealStore(db: SupabaseClient, testMode: () => Promise<boolean>): DealStore {
  return {
    list: async () =>
      ((check(await db.from("channel_deals").select("*").eq("is_test", await testMode()).order("deal_name")) ?? []) as DealRow[]).map(
        (r): ChannelDeal => ({
          id: r.id,
          clientId: r.client_id,
          hubspotDealId: r.hubspot_deal_id,
          dealName: r.deal_name,
          channel: r.channel as Channel | null,
          monthlyBudget: num(r.monthly_budget),
          ppcStatus: r.ppc_status,
          isTest: r.is_test,
        }),
      ),
  };
}

export function testSeedStore(db: SupabaseClient): TestSeedStore {
  return {
    load: async (rows) => {
      const res = checkOne(await db.rpc("load_test_seed", { p_clients: rows.clients, p_deals: rows.deals }).single<{ clients: number; deals: number }>());
      return { clients: Number(res.clients), deals: Number(res.deals) };
    },
    isLoaded: async () => {
      const res = await db.from("channel_deals").select("id", { count: "exact", head: true }).eq("is_test", true);
      if (res.error) throw new Error(res.error.message);
      return (res.count ?? 0) > 0;
    },
  };
}

type CallRow = {
  id: number;
  at: string;
  service: OutboundCall["service"];
  method: string;
  url: string;
  purpose: string;
  request_body: unknown;
  status: number | null;
  response_body: unknown;
  fake: boolean;
  test_mode: boolean;
  error: string | null;
  replay_of: number | null;
  actor_id: string | null;
};
const toCall = (r: CallRow): OutboundCall => ({
  id: Number(r.id),
  at: r.at,
  service: r.service,
  method: r.method,
  url: r.url,
  purpose: r.purpose,
  requestBody: r.request_body,
  status: r.status,
  responseBody: r.response_body,
  fake: r.fake,
  testMode: r.test_mode,
  error: r.error,
  replayOf: r.replay_of === null ? null : Number(r.replay_of),
  actorId: r.actor_id,
});

export function outboundLog(db: SupabaseClient): OutboundLog {
  return {
    write: async (c) =>
      toCall(
        checkOne(
          await db
            .from("outbound_calls")
            .insert({
              service: c.service,
              method: c.method,
              url: c.url,
              purpose: c.purpose,
              request_body: c.requestBody,
              status: c.status,
              response_body: c.responseBody,
              fake: c.fake,
              test_mode: c.testMode,
              error: c.error,
              replay_of: c.replayOf,
              actor_id: c.actorId,
            })
            .select("*")
            .single<CallRow>(),
        ),
      ),
    get: async (id) => {
      const r = check(await db.from("outbound_calls").select("*").eq("id", id).maybeSingle<CallRow>());
      return r ? toCall(r) : null;
    },
    list: async (f = {}) => {
      let q = db.from("outbound_calls").select("*").order("id", { ascending: false }).limit(f.limit ?? 50);
      if (f.service) q = q.eq("service", f.service);
      if (f.testMode !== undefined) q = q.eq("test_mode", f.testMode);
      return ((check(await q) ?? []) as CallRow[]).map(toCall);
    },
  };
}

type SettingRow = {
  key: string;
  scope: Target["scope"];
  size_band: SizeBand | null;
  client_id: string | null;
  channel: string | null;
  value: SettingValue;
};

function rowTarget(r: { scope: Target["scope"]; size_band: SizeBand | null; client_id: string | null; channel: string | null }): Target {
  switch (r.scope) {
    case "global":
      return { scope: "global" };
    case "size_band":
      return { scope: "size_band", sizeBand: r.size_band! };
    case "client":
      return { scope: "client", clientId: r.client_id! };
    case "client_channel":
      return { scope: "client_channel", clientId: r.client_id!, channel: r.channel as Channel };
  }
}

type ChangeRow = {
  id: number;
  at: string;
  source: ChangeEntry["source"];
  actor_id: string | null;
  actor_name: string;
  kind: string;
  action: ChangeEntry["action"];
  subject: string;
  scope_label: string;
  client_id: string | null;
  before: unknown;
  after: unknown;
  reason: string;
  setting_key: string | null;
  setting_target: Target | null;
  restores_id: number | null;
};

const toEntry = (r: ChangeRow, restoredById: number | null): ChangeEntry => ({
  id: Number(r.id),
  at: r.at,
  source: r.source,
  actorId: r.actor_id,
  actorName: r.actor_name,
  kind: r.kind,
  action: r.action,
  subject: r.subject,
  scopeLabel: r.scope_label,
  clientId: r.client_id,
  before: r.before,
  after: r.after,
  reason: r.reason,
  settingKey: r.setting_key,
  settingTarget: r.setting_target,
  restoresId: r.restores_id === null ? null : Number(r.restores_id),
  restoredById,
});

async function restoredBy(db: SupabaseClient, ids: number[]): Promise<Map<number, number>> {
  if (!ids.length) return new Map();
  const rows = (check(await db.from("change_log").select("id, restores_id").in("restores_id", ids)) ?? []) as {
    id: number;
    restores_id: number;
  }[];
  return new Map(rows.map((r) => [Number(r.restores_id), Number(r.id)]));
}

export function settingsStore(db: SupabaseClient): SettingsStore {
  return {
    list: async () =>
      ((check(await db.from("settings").select("key, scope, size_band, client_id, channel, value")) ?? []) as SettingRow[]).map(
        (r): StoredSetting => ({ key: r.key, target: rowTarget(r), value: r.value }),
      ),
    save: async (s) => {
      const t = s.target;
      const row = checkOne(
        await db
          .rpc("save_setting", {
            p_key: s.key,
            p_scope: t.scope,
            p_size_band: t.scope === "size_band" ? t.sizeBand : null,
            p_client_id: t.scope === "client" || t.scope === "client_channel" ? t.clientId : null,
            p_channel: t.scope === "client_channel" ? t.channel : null,
            p_target: targetKey(t),
            p_target_json: t,
            p_value: s.value,
            p_actor_id: s.actor.id,
            p_actor_name: s.actor.name,
            p_reason: s.reason,
            p_subject: s.subject,
            p_scope_label: s.scopeLabel,
            p_restores_id: s.restoresId ?? null,
          })
          .single<ChangeRow>(),
      );
      return toEntry(row, null);
    },
  };
}

export function changeLog(db: SupabaseClient): ChangeLog {
  return {
    list: async (filter = {}) => {
      let q = db.from("change_log").select("*").order("at", { ascending: false }).order("id", { ascending: false }).limit(filter.limit ?? 200);
      if (filter.source) q = q.eq("source", filter.source);
      const rows = (check(await q) ?? []) as ChangeRow[];
      const by = await restoredBy(db, rows.map((r) => Number(r.id)));
      return rows.map((r) => toEntry(r, by.get(Number(r.id)) ?? null));
    },
    get: async (id) => {
      const r = check(await db.from("change_log").select("*").eq("id", id).maybeSingle<ChangeRow>());
      if (!r) return null;
      return toEntry(r, (await restoredBy(db, [id])).get(id) ?? null);
    },
  };
}

type RunRow = {
  id: number;
  job: string;
  started_at: string;
  finished_at: string | null;
  result: Run["result"];
  record_count: number | null;
  expects_records: boolean;
  message: string | null;
  is_test: boolean;
};
const toRun = (r: RunRow): Run => ({
  id: Number(r.id),
  job: r.job,
  startedAt: r.started_at,
  finishedAt: r.finished_at,
  result: r.result,
  recordCount: r.record_count,
  expectsRecords: r.expects_records,
  message: r.message,
  isTest: r.is_test,
});

export function runStore(db: SupabaseClient): RunStore {
  return {
    start: async (i) =>
      toRun(checkOne(await db.from("runs").insert({ job: i.job, expects_records: i.expectsRecords, is_test: i.isTest }).select("*").single<RunRow>())),
    finish: async (id, i) =>
      toRun(
        checkOne(
          await db
            .from("runs")
            .update({ result: i.result, record_count: i.recordCount, message: i.message, finished_at: new Date().toISOString() })
            .eq("id", id)
            .select("*")
            .single<RunRow>(),
        ),
      ),
    list: async (limit = 50) =>
      ((check(await db.from("runs").select("*").order("started_at", { ascending: false }).limit(limit)) ?? []) as RunRow[]).map(toRun),
  };
}
