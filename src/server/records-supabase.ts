import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Channel, Client, SizeBand } from "@/lib/clients";
import type { SettingValue } from "@/lib/settings/catalogue";
import { targetKey, type StoredSetting, type Target } from "@/lib/settings/resolve";
import type { ChangeEntry, ChangeLog, ClientStore, Run, RunStore, SettingsStore } from "./deps";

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

type ClientRow = { id: string; name: string; size_band: SizeBand | null; channels: string[]; is_test: boolean };
const toClient = (r: ClientRow): Client => ({
  id: r.id,
  name: r.name,
  sizeBand: r.size_band,
  channels: r.channels as Channel[],
  isTest: r.is_test,
});

export function clientStore(db: SupabaseClient): ClientStore {
  return {
    list: async () => ((check(await db.from("clients").select("*").order("name")) ?? []) as ClientRow[]).map(toClient),
    get: async (id) => {
      if (!UUID.test(id)) return null;
      const r = check(await db.from("clients").select("*").eq("id", id).maybeSingle<ClientRow>());
      return r ? toClient(r) : null;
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
