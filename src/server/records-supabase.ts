import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Channel, ChannelDeal, Client, PpcStatus, RemovedReason, SizeBand } from "@/lib/clients";
import { seedPortal, withStage, type PortalObject } from "@/lib/test-mode/fake-hubspot";
import type { SettingValue } from "@/lib/settings/catalogue";
import { targetKey, type StoredSetting, type Target } from "@/lib/settings/resolve";
import type { MetricRow } from "@/lib/windsor-load";
import { OVERALL, type ClientKpiSetup, type ClientType, type KpiKey, type KpiScope } from "@/lib/kpis";
import type {
  Alert,
  AlertStore,
  ChangeEntry,
  ChangeLog,
  ChannelFeed,
  ClientStore,
  DealStore,
  FeedStore,
  HubspotSyncStore,
  LinkedAccount,
  LinkedAccountStore,
  MetricStore,
  Run,
  RunStore,
  SettingsStore,
  StoredMetric,
  TestPortalStore,
  TestSeedStore,
  TestWindsorStore,
  BudgetChangeStore,
  BudgetEdit,
  BudgetEditStore,
  HeldChange,
  HeldPatch,
  HubspotMark,
  StoredBudgetLine,
  Extra,
  ExtraStore,
  TestClockStore,
  SlackPostStore,
  WindsorAccountStore,
  LinkLogLine,
  KpiStore,
  HealthCheckStore,
  ProblemReport,
  ProblemReportStore,
  SystemState,
  SystemStateStore,
} from "./deps";
import type { KeyOutcome } from "@/lib/cut-off";
import type { HealthLevel } from "@/lib/health";
import { reportRef, type RecentError } from "@/lib/problem-report";
import type { WindsorAccount } from "@/lib/linking";
import type { OutboundCall, OutboundLog } from "./outbound/http";
import { StaleBudget } from "./deps";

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
  hubspot_company_id: string | null;
  ppc_status: PpcStatus;
  mute_until: string | null;
  removed_in_hubspot_at: string | null;
  removed_reason: RemovedReason | null;
  removal_reported_at: string | null;
  merged_into: string | null;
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
  hubspotCompanyId: r.hubspot_company_id,
  ppcStatus: r.ppc_status,
  muteUntil: r.mute_until,
  removedInHubspotAt: r.removed_in_hubspot_at,
  removedReason: r.removed_reason,
  removalReportedAt: r.removal_reported_at,
  mergedInto: r.merged_into,
});

/** Only the current world's clients: test ones in test mode, real ones otherwise. */
type HeldRow = {
  id: number | string;
  client_id: string;
  deal_id: string | null;
  field: HeldChange["field"];
  old_value: number | string | null;
  new_value: number | string | null;
  status: HeldChange["status"];
  changed_by: string | null;
  conflict_edit_id: number | string | null;
  escalated_at: string | null;
  reminders: number | null;
  last_reminded_at: string | null;
  resolved_by: string | null;
  reason: string | null;
  resolved_at: string | null;
  created_at: string;
};
const toHeld = (r: HeldRow): HeldChange => ({
  id: Number(r.id),
  clientId: r.client_id,
  dealId: r.deal_id,
  field: r.field,
  oldValue: r.old_value === null ? null : Number(r.old_value),
  newValue: r.new_value === null ? null : Number(r.new_value),
  status: r.status,
  changedBy: r.changed_by,
  conflictEditId: r.conflict_edit_id === null ? null : Number(r.conflict_edit_id),
  escalatedAt: r.escalated_at,
  reminders: r.reminders ?? 0,
  lastRemindedAt: r.last_reminded_at,
  resolvedBy: r.resolved_by,
  reason: r.reason,
  resolvedAt: r.resolved_at,
  createdAt: r.created_at,
});

export function clientStore(db: SupabaseClient, testMode: () => Promise<boolean>): ClientStore {
  return {
    list: async () =>
      ((check(await db.from("clients").select("*").eq("is_test", await testMode()).order("name")) ?? []) as ClientRow[]).map(toClient),
    get: async (id) => {
      if (!UUID.test(id)) return null;
      const r = check(await db.from("clients").select("*").eq("id", id).eq("is_test", await testMode()).maybeSingle<ClientRow>());
      return r ? toClient(r) : null;
    },
    setSizeBand: async (id, band) => {
      check(await db.from("clients").update({ size_band: band }).eq("id", id).eq("is_test", await testMode()));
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
  account_manager: string | null;
  performance_channel: string | null;
  removed_in_hubspot_at: string | null;
  removed_reason: RemovedReason | null;
  removal_reported_at: string | null;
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
          accountManager: r.account_manager,
          performanceChannel: r.performance_channel,
          removedInHubspotAt: r.removed_in_hubspot_at,
          removedReason: r.removed_reason,
          removalReportedAt: r.removal_reported_at,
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
    countSince: async (f) => {
      const { count, error } = await db.from("outbound_calls").select("id", { count: "exact", head: true }).eq("service", f.service).eq("test_mode", f.testMode).gte("at", f.since);
      if (error) throw new Error(error.message);
      return count ?? 0;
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
  hubspot_result?: string | null;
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
  hubspotResult: r.hubspot_result ?? null,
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
      if (filter.clientIds) q = q.in("client_id", filter.clientIds);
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

// Ticket #5: linked accounts, loaded figures, feed states and alerts. Each row carries
// is_test, and every read and write is for the current world only.

type LinkRow = { id: string; deal_id: string; connector: string; account_id: string; account_name: string | null; is_test: boolean };
const toLink = (r: LinkRow): LinkedAccount => ({ id: r.id, dealId: r.deal_id, connector: r.connector, accountId: r.account_id, accountName: r.account_name, isTest: r.is_test });

export function linkedAccountStore(db: SupabaseClient, testMode: () => Promise<boolean>): LinkedAccountStore {
  return {
    list: async () => ((check(await db.from("linked_accounts").select("*").eq("is_test", await testMode())) ?? []) as LinkRow[]).map(toLink),
    link: async (i) => {
      const t = await testMode();
      const row = { deal_id: i.dealId, connector: i.connector, account_id: i.accountId, account_name: i.accountName, linked_by: i.linkedBy, is_test: t };
      const res = await db.from("linked_accounts").upsert(row, { onConflict: "is_test,connector,account_id", ignoreDuplicates: true }).select("*");
      const written = (check(res) as LinkRow[] | null)?.[0];
      if (written) return toLink(written);
      return toLink(
        checkOne(await db.from("linked_accounts").select("*").eq("is_test", t).eq("connector", i.connector).eq("account_id", i.accountId).single<LinkRow>()),
      );
    },
    confirm: async (i) => {
      const t = await testMode();
      const out = checkOne(
        await db
          .rpc("confirm_account_link", {
            p_is_test: t,
            p_deal_id: i.dealId,
            p_connector: i.connector,
            p_account_id: i.accountId,
            p_account_name: i.accountName,
            p_actor_id: i.actor.id,
            p_actor_name: i.actor.name,
            p_log: logJson(i.log),
          })
          .single<{ link_id: string; log_id: number }>(),
      );
      const link = toLink(checkOne(await db.from("linked_accounts").select("*").eq("id", out.link_id).single<LinkRow>()));
      return { link, entry: await entryById(db, Number(out.log_id)) };
    },
    unlink: async (i) => {
      const t = await testMode();
      const id = check(
        await db.rpc("unlink_account", { p_is_test: t, p_connector: i.connector, p_account_id: i.accountId, p_actor_id: i.actor.id, p_actor_name: i.actor.name, p_log: logJson(i.log) }),
      ) as number;
      return entryById(db, Number(id));
    },
  };
}

const logJson = (l: LinkLogLine) => ({ subject: l.subject, scope_label: l.scopeLabel, client_id: l.clientId, before: l.before ?? null, after: l.after ?? null, reason: l.reason });

async function entryById(db: SupabaseClient, id: number): Promise<ChangeEntry> {
  const e = await changeLog(db).get(id);
  if (!e) throw new Error("Change-log line missing");
  return e;
}

// Ticket #8: Windsor's account list and test mode's "connected later" accounts.
type WindsorAccountRow = {
  connector: string;
  account_id: string;
  account_name: string;
  first_seen_at: string;
  last_seen_at: string;
  ignored_at: string | null;
  ignored_by: string | null;
  ignore_reason: string | null;
};

const toWindsorAccount = (r: WindsorAccountRow): WindsorAccount => ({
  connector: r.connector,
  accountId: r.account_id,
  accountName: r.account_name,
  firstSeenAt: r.first_seen_at,
  lastSeenAt: r.last_seen_at,
  ignoredAt: r.ignored_at,
  ignoredBy: r.ignored_by,
  ignoreReason: r.ignore_reason,
});

export function windsorAccountStore(db: SupabaseClient, testMode: () => Promise<boolean>): WindsorAccountStore {
  return {
    list: async () => ((check(await db.from("windsor_accounts").select("*").eq("is_test", await testMode()).order("first_seen_at")) ?? []) as WindsorAccountRow[]).map(toWindsorAccount),
    seen: async (accounts, at) => {
      const added = check(
        await db.rpc("windsor_accounts_seen", {
          p_is_test: await testMode(),
          p_accounts: accounts.map((a) => ({ connector: a.connector, account_id: a.accountId, account_name: a.accountName })),
          p_at: at,
        }),
      ) as number;
      return { added: Number(added ?? 0) };
    },
    resetTest: async () => {
      check(await db.from("windsor_accounts").delete().eq("is_test", true));
    },
    setIgnored: async (i) => {
      const id = check(
        await db.rpc("set_account_ignored", {
          p_is_test: await testMode(),
          p_connector: i.connector,
          p_account_id: i.accountId,
          p_ignored: i.ignored,
          p_actor_id: i.actor.id,
          p_actor_name: i.actor.name,
          p_log: logJson(i.log),
        }),
      ) as number;
      return entryById(db, Number(id));
    },
  };
}

export function budgetChangeStore(db: SupabaseClient, testMode: () => Promise<boolean>): BudgetChangeStore {
  type Row = { deal_id: string; effective_from: string; monthly_budget: number | string | null; previous_budget: number | string | null; source: "hubspot" | "app"; recorded_at: string };
  return {
    list: async (fromDate) => {
      const rows = (check(
        await db.from("budget_changes").select("deal_id, effective_from, monthly_budget, previous_budget, source, recorded_at").eq("is_test", await testMode()).gte("effective_from", fromDate).order("effective_from").order("id"),
      ) ?? []) as Row[];
      return rows.map((r) => ({ dealId: r.deal_id, effectiveFrom: r.effective_from, monthlyBudget: num(r.monthly_budget), previousBudget: num(r.previous_budget), source: r.source, recordedAt: r.recorded_at }));
    },
    record: async (changes) => {
      if (!changes.length) return;
      const t = await testMode();
      check(
        await db.from("budget_changes").insert(
          changes.map((c) => ({ deal_id: c.dealId, effective_from: c.effectiveFrom, monthly_budget: c.monthlyBudget, previous_budget: c.previousBudget, source: c.source, is_test: t })),
        ),
      );
    },
  };
}

type ExtraRow = {
  id: string;
  deal_id: string;
  name: string;
  amount: number | string;
  start_date: string;
  end_date: string;
  reason: string;
  client_approved: boolean;
  campaigns: { id: string; name: string }[] | null;
  created_at: string;
  ended_at: string | null;
  ended_spent: number | string | null;
  ended_unspent: number | string | null;
  ended_reported_at: string | null;
};
const toExtra = (r: ExtraRow): Extra => ({
  id: r.id,
  dealId: r.deal_id,
  name: r.name,
  amount: Number(r.amount),
  start: r.start_date,
  end: r.end_date,
  reason: r.reason,
  clientApproved: r.client_approved,
  campaigns: Array.isArray(r.campaigns) ? r.campaigns : [],
  createdAt: r.created_at,
  endedAt: r.ended_at,
  endedSpent: r.ended_spent === null ? null : Number(r.ended_spent),
  endedUnspent: r.ended_unspent === null ? null : Number(r.ended_unspent),
  endedReportedAt: r.ended_reported_at,
});

export function extraStore(db: SupabaseClient, testMode: () => Promise<boolean>): ExtraStore {
  return {
    list: async (fromDate) =>
      ((check(await db.from("extras").select("*").eq("is_test", await testMode()).is("removed_at", null).gte("end_date", fromDate).order("start_date").order("created_at")) ?? []) as ExtraRow[]).map(toExtra),
    save: async (x) =>
      toEntry(
        checkOne(
          await db
            .rpc("save_extra", {
              p_id: x.id,
              p_deal_id: x.dealId,
              p_name: x.name,
              p_amount: x.amount,
              p_start: x.start,
              p_end: x.end,
              p_reason: x.reason,
              p_client_approved: x.clientApproved,
              p_remove: x.remove,
              p_actor_id: x.actor.id,
              p_actor_name: x.actor.name,
              p_subject: x.subject,
              p_campaigns: x.campaigns,
            })
            .single<ChangeRow>(),
        ),
        null,
      ),
    end: async (e) => Boolean(check(await db.rpc("end_extra", { p_id: e.id, p_spent: e.spent, p_unspent: e.unspent, p_line: e.line, p_subject: e.subject }))),
    markReported: async (ids, at) => {
      if (ids.length) check(await db.from("extras").update({ ended_reported_at: at }).in("id", ids));
    },
  };
}

export function testClockStore(db: SupabaseClient): TestClockStore {
  return {
    get: async () => (check(await db.from("test_clock").select("today").eq("id", 1).maybeSingle<{ today: string | null }>())?.today ?? null),
    set: async (today) => {
      check(await db.from("test_clock").upsert({ id: 1, today, set_at: new Date().toISOString() }));
    },
  };
}

export function testWindsorStore(db: SupabaseClient): TestWindsorStore {
  return {
    list: async () =>
      ((check(await db.from("test_windsor_accounts").select("*").order("connected_at")) ?? []) as { connector: string; account_id: string; account_name: string; connected_at: string }[]).map((r) => ({
        connector: r.connector,
        accountId: r.account_id,
        accountName: r.account_name,
        connectedAt: r.connected_at,
      })),
    connect: async (a) => {
      check(await db.from("test_windsor_accounts").upsert({ connector: a.connector, account_id: a.accountId, account_name: a.accountName }, { onConflict: "connector,account_id", ignoreDuplicates: true }));
    },
    clear: async () => {
      check(await db.from("test_windsor_accounts").delete().neq("connector", ""));
    },
  };
}

type MetricDbRow = {
  deal_id: string;
  client_id: string;
  channel: string;
  account_id: string;
  date: string;
  level: MetricRow["level"];
  entity_id: string;
  campaign_id: string;
  campaign_name: string;
  campaign_type: string | null;
  campaign_status: string | null;
  ad_group_id: string | null;
  ad_group_name: string | null;
  ad_group_status: string | null;
  ad_id: string | null;
  ad_name: string | null;
  currency: string;
  spend: number | string;
  impressions: number | string;
  clicks: number | string;
  conversions: number | string;
  conversion_value: number | string | null;
  budget_lost_impression_share: number | string | null;
  daily_budget: number | string | null;
  lifetime_budget: number | string | null;
  shared_budget_id: string | null;
  frequency: number | string | null;
  budget_start: string | null;
  budget_end: string | null;
  loaded_at: string;
};

const toMetric = (r: MetricDbRow): StoredMetric => ({
  dealId: r.deal_id,
  clientId: r.client_id,
  channel: r.channel,
  accountId: r.account_id,
  date: r.date,
  level: r.level,
  entityId: r.entity_id,
  campaignId: r.campaign_id,
  campaignName: r.campaign_name,
  campaignType: r.campaign_type,
  campaignStatus: r.campaign_status,
  adGroupId: r.ad_group_id,
  adGroupName: r.ad_group_name,
  adGroupStatus: r.ad_group_status,
  adId: r.ad_id,
  adName: r.ad_name,
  currency: r.currency,
  spend: Number(r.spend),
  impressions: Number(r.impressions),
  clicks: Number(r.clicks),
  conversions: Number(r.conversions),
  conversionValue: num(r.conversion_value),
  budgetLostImpressionShare: num(r.budget_lost_impression_share),
  dailyBudget: num(r.daily_budget),
  lifetimeBudget: num(r.lifetime_budget),
  sharedBudgetId: r.shared_budget_id,
  frequency: num(r.frequency),
  budgetStart: r.budget_start ?? null,
  budgetEnd: r.budget_end ?? null,
  loadedAt: r.loaded_at,
});

/** Supabase returns at most 1,000 rows a request, so long reads are paged. */
async function readAll<T>(page: (from: number, to: number) => PromiseLike<Result<T[]>>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const rows = check(await page(from, from + 999)) ?? [];
    out.push(...rows);
    if (rows.length < 1000) return out;
  }
}

export function metricStore(db: SupabaseClient, testMode: () => Promise<boolean>): MetricStore {
  return {
    upsert: async (rows, runId) => {
      const t = await testMode();
      const now = new Date().toISOString();
      const dbRows = rows.map((r) => ({
        deal_id: r.dealId,
        client_id: r.clientId,
        channel: r.channel,
        account_id: r.accountId,
        date: r.date,
        level: r.level,
        entity_id: r.entityId,
        campaign_id: r.campaignId,
        campaign_name: r.campaignName,
        campaign_type: r.campaignType,
        campaign_status: r.campaignStatus,
        ad_group_id: r.adGroupId,
        ad_group_name: r.adGroupName,
        ad_group_status: r.adGroupStatus,
        ad_id: r.adId,
        ad_name: r.adName,
        currency: r.currency,
        spend: r.spend,
        impressions: r.impressions,
        clicks: r.clicks,
        conversions: r.conversions,
        conversion_value: r.conversionValue,
        budget_lost_impression_share: r.budgetLostImpressionShare,
        daily_budget: r.dailyBudget,
        lifetime_budget: r.lifetimeBudget,
        shared_budget_id: r.sharedBudgetId,
        frequency: r.frequency,
        budget_start: r.budgetStart,
        budget_end: r.budgetEnd,
        run_id: runId,
        loaded_at: now,
        is_test: t,
      }));
      for (let i = 0; i < dbRows.length; i += 500) {
        check(await db.from("ad_metrics_daily").upsert(dbRows.slice(i, i + 500), { onConflict: "is_test,account_id,date,level,entity_id" }));
      }
      return rows.length;
    },
    newestDates: async (ids) => {
      const t = await testMode();
      const out: Record<string, string | null> = {};
      for (const id of ids) {
        const r = check(
          await db.from("ad_metrics_daily").select("date").eq("is_test", t).eq("account_id", id).order("date", { ascending: false }).limit(1).maybeSingle<{ date: string }>(),
        );
        out[id] = r?.date ?? null;
      }
      return out;
    },
    forClient: async (clientId, from) => {
      const t = await testMode();
      const rows = await readAll<MetricDbRow>((a, b) =>
        db.from("ad_metrics_daily").select("*").eq("is_test", t).eq("client_id", clientId).gte("date", from).order("id").range(a, b),
      );
      return rows.map(toMetric);
    },
    spendByAccount: async (from) => {
      const t = await testMode();
      const rows = await readAll<{ account_id: string; spend: number | string; loaded_at: string }>((a, b) =>
        db.from("ad_metrics_daily").select("account_id,spend,loaded_at").eq("is_test", t).eq("level", "campaign").gte("date", from).order("id").range(a, b),
      );
      const sums = new Map<string, { accountId: string; spend: number; loadedAt: string | null }>();
      for (const r of rows) {
        const prev = sums.get(r.account_id) ?? { accountId: r.account_id, spend: 0, loadedAt: null };
        prev.spend = Math.round((prev.spend + Number(r.spend)) * 100) / 100;
        if (!prev.loadedAt || r.loaded_at > prev.loadedAt) prev.loadedAt = r.loaded_at;
        sums.set(r.account_id, prev);
      }
      return [...sums.values()];
    },
    // Added up in the database (daily_spend_totals, campaign_spend_totals): one request instead of
    // reading every campaign row 1,000 at a time (speed, 17 Dec). Same totals, same order.
    // With a client (or its deals), only those rows are added up (client_daily_spend_totals,
    // deal_campaign_spend_totals, client_kpi_daily_figures): a client page then reads its own
    // figures, not every client's, so it stays quick as clients are added (speed, 17 Dec).
    dailySpend: async (from, clientId) => {
      const rows = (check(
        await (clientId
          ? db.rpc("client_daily_spend_totals", { p_is_test: await testMode(), p_from: from, p_client_id: clientId })
          : db.rpc("daily_spend_totals", { p_is_test: await testMode(), p_from: from })),
      ) ?? []) as { client_id: string; channel: string; date: string; spend: number | string }[];
      return rows.map((r) => ({ clientId: r.client_id, channel: r.channel, date: r.date, spend: Math.round(Number(r.spend) * 100) / 100 }));
    },
    campaignSpend: async (from, dealIds) => {
      if (dealIds && !dealIds.length) return [];
      const rows = (check(
        await (dealIds
          ? db.rpc("deal_campaign_spend_totals", { p_is_test: await testMode(), p_from: from, p_deal_ids: dealIds })
          : db.rpc("campaign_spend_totals", { p_is_test: await testMode(), p_from: from })),
      ) ?? []) as { deal_id: string; campaign_id: string; campaign_name: string; date: string; spend: number | string }[];
      return rows.map((r) => ({ dealId: r.deal_id, campaignId: r.campaign_id, campaignName: r.campaign_name, date: r.date, spend: Math.round(Number(r.spend) * 100) / 100 }));
    },
    kpiFigures: async (from, clientId) => {
      // Added up per client channel and day in the database (kpi_daily_figures), one row per client channel.
      type Day = { date: string; spend: number; impressions: number; clicks: number; conversions: number; value: number | null; lostWeighted: number; lostImpressions: number; freqWeighted: number; freqImpressions: number };
      const rows = (check(
        await (clientId
          ? db.rpc("client_kpi_daily_figures", { p_is_test: await testMode(), p_from: from, p_client_id: clientId })
          : db.rpc("kpi_daily_figures", { p_is_test: await testMode(), p_from: from })),
      ) ?? []) as { client_id: string; channel: string; days: Day[] }[];
      return rows.flatMap((r) =>
        r.days.map((d) => ({
          clientId: r.client_id,
          channel: r.channel,
          date: d.date,
          spend: Number(d.spend),
          impressions: Number(d.impressions),
          clicks: Number(d.clicks),
          conversions: Number(d.conversions),
          value: d.value === null ? null : Number(d.value),
          lostWeighted: Number(d.lostWeighted),
          lostImpressions: Number(d.lostImpressions),
          freqWeighted: Number(d.freqWeighted),
          freqImpressions: Number(d.freqImpressions),
        })),
      );
    },
    windowTotals: async (from, to, clientId) => {
      // Added up per channel deal and entity in the database (winner_totals), names from the newest day.
      type Row = {
        deal_id: string; client_id: string; channel: string; account_id: string; level: "campaign" | "ad_group" | "ad"; entity_id: string;
        campaign_id: string; campaign_name: string; campaign_type: string | null; campaign_status: string | null;
        ad_group_id: string | null; ad_group_name: string | null; ad_group_status: string | null; ad_name: string | null;
        spend: number | string; conversions: number | string; value: number | string | null; impressions: number | string; clicks: number | string;
      };
      const t = await testMode();
      // With a client, only its rows (client_winner_totals): a client page stays quick with 67+ clients.
      const rows = await readAll<Row>((a, b) =>
        (clientId ? db.rpc("client_winner_totals", { p_is_test: t, p_from: from, p_to: to, p_client_id: clientId }) : db.rpc("winner_totals", { p_is_test: t, p_from: from, p_to: to })).range(a, b),
      );
      return rows.map((r) => ({
        dealId: r.deal_id,
        clientId: r.client_id,
        channel: r.channel,
        accountId: r.account_id,
        level: r.level,
        entityId: r.entity_id,
        campaignId: r.campaign_id,
        campaignName: r.campaign_name,
        campaignType: r.campaign_type,
        campaignStatus: r.campaign_status,
        adGroupId: r.ad_group_id,
        adGroupName: r.ad_group_name,
        adGroupStatus: r.ad_group_status,
        adName: r.ad_name,
        spend: Number(r.spend),
        conversions: Number(r.conversions),
        value: r.value === null ? null : Number(r.value),
        impressions: Number(r.impressions),
        clicks: Number(r.clicks),
      }));
    },
  };
}

type FeedRow = { client_id: string; channel: string; state: ChannelFeed["state"]; reason: string | null; last_good_date: string | null; last_good_at: string | null; checked_at: string };

export function feedStore(db: SupabaseClient, testMode: () => Promise<boolean>): FeedStore {
  return {
    list: async () =>
      ((check(await db.from("channel_feeds").select("*").eq("is_test", await testMode())) ?? []) as FeedRow[]).map((r) => ({
        clientId: r.client_id,
        channel: r.channel,
        state: r.state,
        reason: r.reason,
        lastGoodDate: r.last_good_date,
        lastGoodAt: r.last_good_at,
        checkedAt: r.checked_at,
      })),
    save: async (f, runId) => {
      check(
        await db.from("channel_feeds").upsert(
          {
            client_id: f.clientId,
            channel: f.channel,
            state: f.state,
            reason: f.reason,
            last_good_date: f.lastGoodDate,
            last_good_at: f.lastGoodAt,
            checked_at: f.checkedAt,
            run_id: runId,
            is_test: await testMode(),
          },
          { onConflict: "client_id,channel" },
        ),
      );
    },
  };
}

type AlertRow = {
  id: number;
  ref: string;
  type: string;
  client_id: string | null;
  channel: string | null;
  account_id: string | null;
  account_manager: string | null;
  title: string;
  detail: string;
  status: Alert["status"];
  route: Alert["route"];
  severity: Alert["severity"];
  opened_at: string;
  last_seen_at: string | null;
  times_seen: number;
  known_at: string | null;
  known_by: string | null;
  known_note: string | null;
  remind_on: string | null;
  reminders: number | null;
  last_reminded_at: string | null;
  escalated_at: string | null;
  closed_at: string | null;
  closed_reason: string | null;
  closed_by: string | null;
};
const toAlert = (r: AlertRow): Alert => ({
  id: Number(r.id),
  ref: r.ref,
  type: r.type,
  clientId: r.client_id,
  channel: r.channel,
  accountId: r.account_id,
  accountManager: r.account_manager,
  title: r.title,
  detail: r.detail,
  status: r.status,
  route: r.route,
  severity: r.severity,
  openedAt: r.opened_at,
  lastSeenAt: r.last_seen_at,
  timesSeen: Number(r.times_seen ?? 1),
  knownAt: r.known_at,
  knownBy: r.known_by,
  knownNote: r.known_note,
  remindOn: r.remind_on,
  reminders: Number(r.reminders ?? 0),
  lastRemindedAt: r.last_reminded_at,
  escalatedAt: r.escalated_at,
  closedAt: r.closed_at,
  closedReason: r.closed_reason,
  closedBy: r.closed_by,
});

export function alertStore(db: SupabaseClient, testMode: () => Promise<boolean>): AlertStore {
  const one = async (id: number) => {
    const rows = (check(await db.from("alerts").select("*").eq("id", id).eq("is_test", await testMode()).limit(1)) ?? []) as AlertRow[];
    return rows[0] ? toAlert(rows[0]) : null;
  };
  return {
    open: async (a) => {
      const res = checkOne(
        await db
          .rpc("raise_alert", {
            p_type: a.type,
            p_prefix: a.prefix,
            p_client_id: a.clientId,
            p_channel: a.channel,
            p_account_id: a.accountId ?? null,
            p_account_manager: a.accountManager,
            p_title: a.title,
            p_detail: a.detail,
            p_route: a.route ?? "immediate",
            p_severity: a.severity ?? "high",
            p_run_id: a.runId,
            p_is_test: await testMode(),
          })
          .single<{ alert_id: number; alert_ref: string; created: boolean }>(),
      );
      const row = checkOne(await db.from("alerts").select("*").eq("id", res.alert_id).single<AlertRow>());
      return { alert: toAlert(row), created: res.created };
    },
    close: async (q) => {
      let query = db
        .from("alerts")
        .update({ status: "closed", closed_at: new Date().toISOString(), closed_reason: q.reason })
        .eq("is_test", await testMode())
        .eq("client_id", q.clientId)
        .eq("type", q.type)
        .neq("status", "closed");
      query = q.channel === null ? query.is("channel", null) : query.eq("channel", q.channel);
      const rows = (check(await query.select("*")) ?? []) as AlertRow[];
      return rows[0] ? toAlert(rows[0]) : null;
    },
    closeById: async (id, q) => {
      const rows = (check(
        await db
          .from("alerts")
          .update({ status: "closed", closed_at: new Date().toISOString(), closed_reason: q.reason, closed_by: q.by })
          .eq("id", id)
          .eq("is_test", await testMode())
          .neq("status", "closed")
          .select("*"),
      ) ?? []) as AlertRow[];
      return rows[0] ? toAlert(rows[0]) : null;
    },
    markKnown: async (id, q) => {
      const rows = (check(
        await db
          .from("alerts")
          .update({ status: "known", known_at: new Date().toISOString(), known_by: q.by, known_note: q.note, remind_on: q.remindOn })
          .eq("id", id)
          .eq("is_test", await testMode())
          .eq("status", "open")
          .select("*"),
      ) ?? []) as AlertRow[];
      return rows[0] ? toAlert(rows[0]) : null;
    },
    markEscalated: async (id) => {
      const rows = (check(
        await db.from("alerts").update({ escalated_at: new Date().toISOString() }).eq("id", id).eq("is_test", await testMode()).neq("status", "closed").is("escalated_at", null).select("*"),
      ) ?? []) as AlertRow[];
      return rows[0] ? toAlert(rows[0]) : one(id);
    },
    remind: async (id, q) => {
      const current = await one(id);
      if (!current || current.status !== "known") return null;
      const now = new Date().toISOString();
      const rows = (check(
        await db
          .from("alerts")
          .update({
            status: "open",
            remind_on: null,
            reminders: current.reminders + 1,
            last_reminded_at: now,
            ...(q.escalated && !current.escalatedAt ? { escalated_at: now } : {}),
          })
          .eq("id", id)
          .eq("is_test", await testMode())
          .eq("status", "known")
          .select("*"),
      ) ?? []) as AlertRow[];
      return rows[0] ? toAlert(rows[0]) : null;
    },
    get: one,
    list: async (f = {}) => {
      let query = db.from("alerts").select("*").eq("is_test", await testMode());
      if (Array.isArray(f.status)) query = query.in("status", f.status);
      else if (f.status) query = query.eq("status", f.status);
      if (f.clientId) query = query.eq("client_id", f.clientId);
      return ((check(await query.order("opened_at", { ascending: false }).limit(1000)) ?? []) as AlertRow[]).map(toAlert);
    },
  };
}

export function hubspotSyncStore(db: SupabaseClient): HubspotSyncStore {
  return {
    apply: async (plan, reason) => {
      check(
        await db.rpc("apply_hubspot_sync", {
          p_clients: plan.clients.map((c) => ({
            id: c.id,
            name: c.name,
            size_band: c.sizeBand,
            channels: c.channels,
            is_test: c.isTest,
            account_manager: c.accountManager ?? null,
            total_budget: c.totalBudget ?? null,
            currency: c.currency ?? "AUD",
            hubspot_company_id: c.hubspotCompanyId ?? null,
            ppc_status: c.ppcStatus ?? "active",
            removed_in_hubspot_at: c.removedInHubspotAt ?? null,
            removed_reason: c.removedReason ?? null,
            merged_into: c.mergedInto ?? null,
          })),
          p_deals: plan.deals.map((d) => ({
            id: d.id,
            client_id: d.clientId,
            hubspot_deal_id: d.hubspotDealId,
            deal_name: d.dealName,
            channel: d.channel,
            monthly_budget: d.monthlyBudget,
            ppc_status: d.ppcStatus,
            is_test: d.isTest,
            account_manager: d.accountManager ?? null,
            performance_channel: d.performanceChannel ?? null,
            removed_in_hubspot_at: d.removedInHubspotAt ?? null,
            removed_reason: d.removedReason ?? null,
          })),
          p_changes: plan.changes.map((x) => ({
            kind: x.kind,
            action: x.action,
            subject: x.subject,
            scope_label: x.scopeLabel,
            client_id: x.clientId,
            before: x.before ?? null,
            after: x.after ?? null,
          })),
          p_reason: reason,
        }),
      );
    },
    setMute: async (m) =>
      toEntry(
        checkOne(
          await db
            .rpc("set_client_mute", { p_client_id: m.clientId, p_until: m.until, p_actor_id: m.actor.id, p_actor_name: m.actor.name, p_reason: m.reason })
            .single<ChangeRow>(),
        ),
        null,
      ),
    markRemovalsReported: async ({ clientIds, dealIds, at }) => {
      if (clientIds.length) check(await db.from("clients").update({ removal_reported_at: at }).in("id", clientIds));
      if (dealIds.length) check(await db.from("channel_deals").update({ removal_reported_at: at }).in("id", dealIds));
    },
  };
}

type PortalRow = {
  object_type: PortalObject["type"];
  id: string;
  properties: Record<string, string | null>;
  company_id: string | null;
  deleted_at: string | null;
  merged_into: string | null;
};
const toPortalRow = (o: PortalObject): PortalRow => ({
  object_type: o.type,
  id: o.id,
  properties: o.properties,
  company_id: o.companyId,
  deleted_at: o.deletedAt,
  merged_into: o.mergedInto,
});

export function testPortalStore(db: SupabaseClient): TestPortalStore {
  const store: TestPortalStore = {
    list: async () => {
      const rows = (check(await db.from("test_hubspot_objects").select("*").order("object_type").order("id")) ?? []) as PortalRow[];
      // A test world loaded before ticket #4 has no portal yet: start it as the seed, so the
      // fake HubSpot never reads as empty (which would mark every test client removed).
      if (rows.length === 0) {
        const seeded = seedPortal();
        await store.replace(seeded);
        return seeded;
      }
      return rows.map((r) => ({
        type: r.object_type,
        id: r.id,
        properties: r.object_type === "deal" ? withStage(r.properties) : r.properties,
        companyId: r.company_id,
        deletedAt: r.deleted_at,
        mergedInto: r.merged_into,
      }));
    },
    save: async (objects) => {
      if (objects.length) check(await db.from("test_hubspot_objects").upsert(objects.map(toPortalRow), { onConflict: "object_type,id" }));
    },
    replace: async (objects) => {
      check(await db.from("test_hubspot_objects").delete().neq("id", ""));
      if (objects.length) check(await db.from("test_hubspot_objects").insert(objects.map(toPortalRow)));
    },
  };
  return store;
}

// Ticket #17: KPI setups. One row per client (its type) and one per KPI switched on per scope.
type KpiTargetRow = { client_id: string; scope: KpiScope; kpi: KpiKey; target: number | string | null; is_main: boolean };

export function kpiStore(db: SupabaseClient, testMode: () => Promise<boolean>): KpiStore {
  return {
    list: async () => {
      const t = await testMode();
      const [types, rows] = await Promise.all([
        readAll<{ client_id: string; client_type: ClientType | null }>((a, b) => db.from("kpi_clients").select("client_id,client_type").eq("is_test", t).order("client_id").range(a, b)),
        readAll<KpiTargetRow>((a, b) => db.from("kpi_targets").select("client_id,scope,kpi,target,is_main").eq("is_test", t).order("id").range(a, b)),
      ]);
      const out = new Map<string, ClientKpiSetup>();
      const of = (id: string) => out.get(id) ?? (out.set(id, { clientId: id, clientType: null, scopes: {} }), out.get(id)!);
      for (const r of types) of(r.client_id).clientType = r.client_type;
      for (const r of rows) {
        const s = of(r.client_id);
        const sc = (s.scopes[r.scope] ??= { main: null, kpis: [] });
        sc.kpis.push({ kpi: r.kpi, target: r.target === null ? null : Number(r.target) });
        if (r.is_main) sc.main = r.kpi;
      }
      return [...out.values()];
    },
    save: async ({ setup, actor, reason, log }) => {
      const t = await testMode();
      const rows = (Object.entries(setup.scopes) as [KpiScope, NonNullable<ClientKpiSetup["scopes"][KpiScope]>][]).flatMap(([scope, sc]) =>
        sc.kpis.map((l) => ({ scope: scope === OVERALL ? "overall" : scope, kpi: l.kpi, target: l.target, is_main: sc.main === l.kpi })),
      );
      const ids = (check(
        await db.rpc("save_kpi_setup", {
          p_client_id: setup.clientId,
          p_client_type: setup.clientType,
          p_rows: rows,
          p_logs: log.map((l) => ({ subject: l.subject, scope_label: l.scopeLabel, before: l.before, after: l.after })),
          p_actor_id: actor?.id ?? null,
          p_actor_name: actor?.name ?? "System",
          p_reason: reason,
          p_is_test: t,
        }),
      ) ?? []) as (number | string | { save_kpi_setup: number })[];
      const out: ChangeEntry[] = [];
      for (const id of ids) out.push(await entryById(db, Number(typeof id === "object" ? id.save_kpi_setup : id)));
      return out;
    },
  };
}

// ---------- Ticket #13: Edit budget ----------

type EditRow = {
  id: number | string;
  client_id: string;
  mode: "client" | "channel";
  deal_id: string | null;
  effective_from: string;
  status: BudgetEdit["status"];
  resolved_from: BudgetEdit["resolvedFrom"];
  reason: string;
  client_approved: boolean;
  big: boolean;
  total_before: number | string | null;
  total_after: number | string | null;
  channels: { deal_id: string; label: string; before: number | null; after: number }[] | null;
  lines: unknown;
  hubspot_result: string;
  error: string | null;
  actor_id: string | null;
  actor_name: string;
  created_at: string;
  resolved_at: string | null;
};

const toEdit = (r: EditRow): BudgetEdit => ({
  id: Number(r.id),
  clientId: r.client_id,
  mode: r.mode,
  dealId: r.deal_id,
  effectiveFrom: r.effective_from,
  status: r.status,
  resolvedFrom: r.resolved_from,
  reason: r.reason,
  clientApproved: r.client_approved,
  big: r.big,
  totalBefore: num(r.total_before),
  totalAfter: num(r.total_after),
  channels: (r.channels ?? []).map((c) => ({ dealId: c.deal_id, label: c.label, before: c.before === null ? null : Number(c.before), after: Number(c.after) })),
  lines: r.lines,
  hubspotResult: r.hubspot_result,
  error: r.error,
  actorId: r.actor_id,
  actorName: r.actor_name,
  createdAt: r.created_at,
  resolvedAt: r.resolved_at,
});

export function budgetEditStore(db: SupabaseClient, testMode: () => Promise<boolean>): BudgetEditStore {
  return {
    save: async (i) => {
      const p: Record<string, unknown> = {
        edit_id: i.editId ?? null,
        client_id: i.clientId,
        mode: i.mode,
        deal_id: i.dealId,
        effective_from: i.effectiveFrom,
        status: i.status,
        reason: i.reason,
        client_approved: i.clientApproved,
        big: i.big,
        total_before: i.totalBefore,
        total_after: i.totalAfter,
        channels: i.channels.map((c) => ({ deal_id: c.dealId, label: c.label, before: c.before, after: c.after })),
        lines: i.lines ?? null,
        hubspot_result: i.hubspotResult,
        error: i.error,
        actor_id: i.actor.id,
        actor_name: i.actor.name,
        system: i.system ?? false,
        apply: i.apply,
        expect_deals: i.expectDeals.map((d) => ({ deal_id: d.dealId, budget: d.budget })),
        budget_changes: i.budgetChanges.map((c) => ({ deal_id: c.dealId, effective_from: c.effectiveFrom, monthly_budget: c.monthlyBudget, previous_budget: c.previousBudget })),
        line_sets: i.lineSets.map((x) => ({
          deal_id: x.dealId,
          month: x.month,
          lines: x.lines.map((l) => ({ start: l.start, end: l.end, amount: l.amount, locked_amount: l.lockedAmount, locked_through: l.lockedThrough, name: l.name ?? null })),
        })),
        log: i.log.map((l) => ({ subject: l.subject, scope_label: l.scopeLabel, before: l.before ?? null, after: l.after ?? null })),
      };
      if (i.totalAfter === null) delete p.total_after;
      if (i.expectTotal !== undefined) p.expect_total = i.expectTotal;
      const res = await db.rpc("save_budget_edit", { p });
      if (res.error) {
        const m = res.error.message.match(/STALE:(\[.*\])/);
        if (m) {
          const now = (JSON.parse(m[1]) as { field: "total" | "channel"; deal_id?: string; now: number | string | null }[]).map((x) => ({ field: x.field, dealId: x.deal_id, now: num(x.now) }));
          throw new StaleBudget(now);
        }
        throw new Error(res.error.message);
      }
      return Number(res.data);
    },
    list: async (f = {}) => {
      let q = db.from("budget_edits").select("*").eq("is_test", await testMode()).order("created_at", { ascending: false }).limit(200);
      if (f.clientId) q = q.eq("client_id", f.clientId);
      if (f.statuses) q = q.in("status", f.statuses);
      return ((check(await q) ?? []) as EditRow[]).map(toEdit);
    },
    get: async (id) => {
      const r = check(await db.from("budget_edits").select("*").eq("id", id).eq("is_test", await testMode()).maybeSingle<EditRow>());
      return r ? toEdit(r) : null;
    },
    lines: async (month) => {
      type L = { deal_id: string; month: string; start_date: string; end_date: string; amount: number | string; locked_amount: number | string; locked_through: string | null; name: string | null; saved_at: string };
      const rows = (check(await db.from("budget_lines").select("*").eq("is_test", await testMode()).eq("month", month).order("start_date")) ?? []) as L[];
      return rows.map((r): StoredBudgetLine => ({
        dealId: r.deal_id,
        month: r.month,
        start: r.start_date,
        end: r.end_date,
        amount: Number(r.amount),
        lockedAmount: Number(r.locked_amount),
        lockedThrough: r.locked_through,
        name: r.name,
        savedAt: r.saved_at,
      }));
    },
    marks: async () => {
      type M = { id: number | string; kind: HubspotMark["kind"]; object_type: HubspotMark["objectType"]; object_id: string; app_value: number | string | null; hubspot_value: number | string | null; client_id: string | null; deal_id: string | null; edit_id: number | string | null; created_at: string };
      const rows = (check(await db.from("hubspot_budget_marks").select("*").eq("is_test", await testMode()).order("id")) ?? []) as M[];
      return rows.map((r) => ({
        id: Number(r.id),
        kind: r.kind,
        objectType: r.object_type,
        objectId: r.object_id,
        appValue: num(r.app_value),
        hubspotValue: num(r.hubspot_value),
        clientId: r.client_id,
        dealId: r.deal_id,
        editId: r.edit_id === null ? null : Number(r.edit_id),
        createdAt: r.created_at,
      }));
    },
    addMarks: async (ms) => {
      if (!ms.length) return [];
      const t = await testMode();
      const rows = (check(
        await db
          .from("hubspot_budget_marks")
          .insert(ms.map((m) => ({ kind: m.kind, object_type: m.objectType, object_id: m.objectId, app_value: m.appValue, hubspot_value: m.hubspotValue, client_id: m.clientId, deal_id: m.dealId, edit_id: m.editId, is_test: t })))
          .select("id"),
      ) ?? []) as { id: number | string }[];
      return rows.map((r) => Number(r.id));
    },
    removeMarks: async (ids) => {
      if (ids.length) check(await db.from("hubspot_budget_marks").delete().in("id", ids));
    },
    held: async (f = {}) => {
      let q = db.from("held_budget_changes").select("*").eq("is_test", await testMode()).order("created_at", { ascending: false });
      if (f.status) q = q.eq("status", f.status);
      return ((check(await q) ?? []) as HeldRow[]).map(toHeld);
    },
    addHeld: async (h) =>
      toHeld(
        checkOne(
          await db
            .from("held_budget_changes")
            .insert({ client_id: h.clientId, deal_id: h.dealId, field: h.field, old_value: h.oldValue, new_value: h.newValue, changed_by: h.changedBy, conflict_edit_id: h.conflictEditId ?? null, is_test: await testMode() })
            .select("*")
            .single<HeldRow>(),
        ),
      ),
    updateHeld: async (id, patch, o = {}) => {
      const row: Record<string, unknown> = {};
      const cols: Record<keyof HeldPatch, string> = { newValue: "new_value", status: "status", escalatedAt: "escalated_at", reminders: "reminders", lastRemindedAt: "last_reminded_at", resolvedBy: "resolved_by", reason: "reason", resolvedAt: "resolved_at", createdAt: "created_at" };
      for (const [k, v] of Object.entries(patch)) if (v !== undefined) row[cols[k as keyof HeldPatch]] = v;
      let q = db.from("held_budget_changes").update(row).eq("id", id).eq("is_test", await testMode());
      if (o.whileWaiting) q = q.eq("status", "waiting");
      const rows = (check(await q.select("*")) ?? []) as HeldRow[];
      return rows[0] ? toHeld(rows[0]) : null;
    },
  };
}

export function slackPostStore(db: SupabaseClient, testMode: () => Promise<boolean>): SlackPostStore {
  type Row = { kind: "summary"; day: string; is_test: boolean; channel: string | null; ts: string | null; claimed_at: string; posted_at: string | null };
  return {
    claim: async (q) => {
      const rows = check(
        await db.from("slack_posts").upsert({ kind: q.kind, day: q.day, is_test: await testMode(), channel: q.channel }, { onConflict: "kind,day,is_test", ignoreDuplicates: true }).select("id"),
      );
      return (rows ?? []).length > 0;
    },
    posted: async (q) => {
      check(await db.from("slack_posts").update({ ts: q.ts, posted_at: new Date().toISOString() }).eq("kind", q.kind).eq("day", q.day).eq("is_test", await testMode()));
    },
    release: async (q) => {
      check(await db.from("slack_posts").delete().eq("kind", q.kind).eq("day", q.day).eq("is_test", await testMode()).is("posted_at", null));
    },
    last: async (kind) => {
      const r = check(await db.from("slack_posts").select("*").eq("kind", kind).eq("is_test", await testMode()).not("posted_at", "is", null).order("posted_at", { ascending: false }).limit(1).maybeSingle<Row>());
      return r ? { kind: r.kind, day: r.day, testMode: r.is_test, channel: r.channel, ts: r.ts, claimedAt: r.claimed_at, postedAt: r.posted_at } : null;
    },
    clearTest: async () => {
      check(await db.from("slack_posts").delete().eq("is_test", true));
    },
  };
}

// ---------- Ticket #23: system state (paused flag), problem reports, outside health checks ----------

type StateRow = {
  paused: boolean;
  paused_at: string | null;
  paused_by: string | null;
  paused_by_name: string | null;
  paused_in_test_mode: boolean;
  keys: KeyOutcome[] | null;
  signed_out_before: string | null;
  resumed_at: string | null;
  resumed_by_name: string | null;
  test_faults: string[] | null;
};
const toState = (r: StateRow): SystemState => ({
  paused: r.paused,
  pausedAt: r.paused_at,
  pausedById: r.paused_by,
  pausedByName: r.paused_by_name,
  pausedInTestMode: r.paused_in_test_mode,
  keys: r.keys ?? [],
  signedOutBefore: r.signed_out_before,
  resumedAt: r.resumed_at,
  resumedByName: r.resumed_by_name,
  testFaults: r.test_faults ?? [],
});

export function systemStateStore(db: SupabaseClient): SystemStateStore {
  const update = async (patch: Partial<StateRow>) => toState(checkOne(await db.from("system_state").update(patch).eq("id", 1).select("*").single<StateRow>()));
  return {
    get: async () => {
      const row = check(await db.from("system_state").select("*").eq("id", 1).maybeSingle<StateRow>());
      return row ? toState(row) : toState({ paused: false, paused_at: null, paused_by: null, paused_by_name: null, paused_in_test_mode: false, keys: [], signed_out_before: null, resumed_at: null, resumed_by_name: null, test_faults: [] });
    },
    pause: (i) => update({ paused: true, paused_at: i.at, paused_by: i.by.id, paused_by_name: i.by.name, paused_in_test_mode: i.testMode, keys: i.keys }),
    resume: (i) => update({ paused: false, resumed_at: i.at, resumed_by_name: i.by.name, keys: i.keys }),
    signOutEveryone: async (at) => {
      await update({ signed_out_before: at });
      const res = await db.rpc("cut_off_sessions");
      if (res.error) throw new Error(res.error.message);
      return Number(res.data ?? 0);
    },
    setTestFaults: async (faults) => void (await update({ test_faults: faults })),
  };
}

type ReportRow = {
  id: number;
  created_at: string;
  user_id: string | null;
  user_name: string;
  page_url: string;
  page_title: string | null;
  message: string;
  version: string;
  recent_errors: RecentError[] | null;
  from_slack: boolean;
  router_status: string | null;
  is_test: boolean;
};
const toReport = (r: ReportRow): ProblemReport => ({
  id: Number(r.id),
  ref: reportRef(Number(r.id)),
  createdAt: r.created_at,
  userId: r.user_id,
  userName: r.user_name,
  pageUrl: r.page_url,
  pageTitle: r.page_title,
  message: r.message,
  version: r.version,
  recentErrors: r.recent_errors ?? [],
  fromSlack: r.from_slack,
  routerStatus: r.router_status,
  isTest: r.is_test,
});

export function problemReportStore(db: SupabaseClient, testMode: () => Promise<boolean>): ProblemReportStore {
  return {
    add: async (r) =>
      toReport(
        checkOne(
          await db
            .from("problem_reports")
            .insert({
              user_id: r.userId,
              user_name: r.userName,
              page_url: r.pageUrl,
              page_title: r.pageTitle,
              message: r.message,
              version: r.version,
              recent_errors: r.recentErrors,
              from_slack: r.fromSlack,
              is_test: await testMode(),
            })
            .select("*")
            .single<ReportRow>(),
        ),
      ),
    setRouterStatus: async (id, status) => void check(await db.from("problem_reports").update({ router_status: status }).eq("id", id)),
    list: async (limit = 20) =>
      ((check(await db.from("problem_reports").select("*").eq("is_test", await testMode()).order("id", { ascending: false }).limit(limit)) ?? []) as ReportRow[]).map(toReport),
  };
}

type CheckRow = { check_name: string; status: HealthLevel; detail: string; data: unknown; checked_at: string; is_test: boolean };

export function healthCheckStore(db: SupabaseClient, testMode: () => Promise<boolean>): HealthCheckStore {
  return {
    latest: async () => {
      const rows = (check(await db.from("health_checks").select("*").eq("is_test", await testMode()).order("checked_at", { ascending: false }).limit(200)) ?? []) as CheckRow[];
      const seen = new Set<string>();
      return rows
        .filter((r) => (seen.has(r.check_name) ? false : (seen.add(r.check_name), true)))
        .map((r) => ({ checkName: r.check_name, status: r.status, detail: r.detail, data: r.data, checkedAt: r.checked_at, isTest: r.is_test }));
    },
    record: async (r) =>
      void check(
        await db.from("health_checks").insert({ check_name: r.checkName, status: r.status, detail: r.detail, data: r.data ?? null, checked_at: r.checkedAt ?? new Date().toISOString(), is_test: await testMode() }),
      ),
  };
}

export async function databaseSize(db: SupabaseClient): Promise<number | null> {
  const res = await db.rpc("app_database_size");
  return res.error ? null : Number(res.data);
}
