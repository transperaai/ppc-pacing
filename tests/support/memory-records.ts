// In-memory stand-ins for ticket #2's records. They follow the same contracts as
// src/server/records-supabase.ts, including save_setting's rules: the value and its
// change-log row are written together, and a restore is a new row.
import { randomUUID } from "node:crypto";
import type { Channel, ChannelDeal, Client, PpcStatus, SizeBand } from "@/lib/clients";
import type { PortalObject } from "@/lib/test-mode/fake-hubspot";
import { TEST_MODE_KEY } from "@/lib/settings/catalogue";
import { resolveSetting } from "@/lib/settings/resolve";
import { targetKey, type StoredSetting } from "@/lib/settings/resolve";
import type {
  Alert,
  AlertStore,
  ChangeEntry,
  ChangeLog,
  ChannelFeed,
  ClientStore,
  DealStore,
  ErrorReport,
  ErrorReporter,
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
  WindsorAccountStore,
  BudgetChange,
  BudgetChangeStore,
  BudgetEdit,
  BudgetEditStore,
  HeldChange,
  HubspotMark,
  StoredBudgetLine,
  Extra,
  ExtraStore,
  TestClockStore,
  SlackPost,
  SlackPostStore,
  LinkLogLine,
  Actor,
  KpiStore,
  HealthCheckRow,
  HealthCheckStore,
  ProblemReport,
  ProblemReportStore,
  SystemState,
  SystemStateStore,
} from "@/server/deps";
import { kpiDays, type ClientKpiSetup } from "@/lib/kpis";
import { addUpEntities } from "@/lib/winners";
import { StaleBudget } from "@/server/deps";
import type { WindsorAccount } from "@/lib/linking";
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
  // Ticket #5: links, loaded figures, feed states and alerts, each tagged with its world.
  const links: LinkedAccount[] = [];
  const metrics = new Map<string, StoredMetric & { isTest: boolean }>();
  const feeds = new Map<string, ChannelFeed & { isTest: boolean }>();
  const alerts: (Alert & { isTest: boolean })[] = [];
  let alertSeq = 1000;
  // Ticket #17: each client's KPI setup, tagged with its world.
  const kpiSetups = new Map<string, ClientKpiSetup & { isTest: boolean }>();
  const clock = { now: new Date("2026-12-15T07:00:00+11:00") };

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
    setSizeBand: async (id, band) => {
      const c = clients.get(id);
      if (c) clients.set(id, { ...c, sizeBand: band });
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
      // Cascades, as in the database: links, figures, feeds and alerts of test clients go too.
      for (let i = links.length - 1; i >= 0; i--) if (links[i].isTest) links.splice(i, 1);
      for (const [k, m] of metrics) if (m.isTest) metrics.delete(k);
      for (const [k, f] of feeds) if (f.isTest) feeds.delete(k);
      for (let i = alerts.length - 1; i >= 0; i--) if (alerts[i].isTest) alerts.splice(i, 1);
      for (let i = budgetChangeRows.length - 1; i >= 0; i--) if (budgetChangeRows[i].isTest) budgetChangeRows.splice(i, 1);
      for (const [k, x] of kpiSetups) if (x.isTest) kpiSetups.delete(k);
      for (const rows of [editRows, lineRows, markRows, heldRows] as { isTest: boolean }[][]) for (let i = rows.length - 1; i >= 0; i--) if (rows[i].isTest) rows.splice(i, 1);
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

  // Ticket #8: Windsor's account list per world, and test mode's "connected later" accounts.
  const windsorRows = new Map<string, WindsorAccount & { isTest: boolean }>();
  const connectedLater: { connector: string; accountId: string; accountName: string; connectedAt: string }[] = [];
  const logLink = (actor: Actor, action: ChangeEntry["action"], l: LinkLogLine): ChangeEntry => {
    if (!l.reason.trim()) throw new Error("reason required");
    const entry: ChangeEntry = {
      id: log.length + 1,
      at: new Date((tick += 60_000)).toISOString(),
      source: "app",
      actorId: actor.id,
      actorName: actor.name,
      kind: "link",
      action,
      subject: l.subject,
      scopeLabel: l.scopeLabel,
      clientId: l.clientId,
      before: l.before ?? null,
      after: l.after ?? null,
      reason: l.reason,
      settingKey: null,
      settingTarget: null,
      restoresId: null,
      restoredById: null,
    };
    log.push(entry);
    return entry;
  };

  const linkedAccounts: LinkedAccountStore = {
    list: async () => {
      const t = await testMode();
      return links.filter((l) => l.isTest === t);
    },
    link: async (i) => {
      const t = await testMode();
      const existing = links.find((l) => l.isTest === t && l.connector === i.connector && l.accountId === i.accountId);
      if (existing) return existing;
      const l: LinkedAccount = { id: randomUUID(), dealId: i.dealId, connector: i.connector, accountId: i.accountId, accountName: i.accountName, isTest: t };
      links.push(l);
      return l;
    },
    confirm: async (i) => {
      const t = await testMode();
      if (links.some((l) => l.isTest === t && l.connector === i.connector && l.accountId === i.accountId)) throw new Error("Already linked");
      const l: LinkedAccount = { id: randomUUID(), dealId: i.dealId, connector: i.connector, accountId: i.accountId, accountName: i.accountName, isTest: t };
      links.push(l);
      const w = windsorRows.get(`${t}|${i.connector}|${i.accountId}`);
      if (w) Object.assign(w, { ignoredAt: null, ignoredBy: null, ignoreReason: null });
      return { link: l, entry: logLink(i.actor, "changed", i.log) };
    },
    unlink: async (i) => {
      const t = await testMode();
      const at = links.findIndex((l) => l.isTest === t && l.connector === i.connector && l.accountId === i.accountId);
      if (at < 0) throw new Error("Not linked");
      links.splice(at, 1);
      return logLink(i.actor, "removed", i.log);
    },
  };

  const windsorAccounts: WindsorAccountStore = {
    list: async () => {
      const t = await testMode();
      return [...windsorRows.values()].filter((a) => a.isTest === t).map(({ isTest: _, ...a }) => a);
    },
    seen: async (accounts, at) => {
      const t = await testMode();
      let added = 0;
      for (const a of accounts) {
        const k = `${t}|${a.connector}|${a.accountId}`;
        const was = windsorRows.get(k);
        if (was) Object.assign(was, { accountName: a.accountName, lastSeenAt: at });
        else {
          added++;
          windsorRows.set(k, { ...a, firstSeenAt: at, lastSeenAt: at, ignoredAt: null, ignoredBy: null, ignoreReason: null, isTest: t });
        }
      }
      return { added };
    },
    resetTest: async () => {
      for (const [k, a] of windsorRows) if (a.isTest) windsorRows.delete(k);
    },
    setIgnored: async (i) => {
      const t = await testMode();
      const w = windsorRows.get(`${t}|${i.connector}|${i.accountId}`);
      if (!w) throw new Error("No such account");
      Object.assign(w, i.ignored ? { ignoredAt: clock.now.toISOString(), ignoredBy: i.actor.id, ignoreReason: i.log.reason } : { ignoredAt: null, ignoredBy: null, ignoreReason: null });
      return logLink(i.actor, i.ignored ? "changed" : "removed", { ...i.log, clientId: null });
    },
  };

  const budgetChangeRows: (BudgetChange & { isTest: boolean })[] = [];
  const budgetChanges: BudgetChangeStore = {
    list: async (from) => {
      const t = await testMode();
      return budgetChangeRows
        .filter((r) => r.isTest === t && r.effectiveFrom >= from)
        .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom))
        .map(({ isTest: _, ...r }) => ({ ...r }));
    },
    record: async (xs) => {
      const t = await testMode();
      const at = new Date((tick += 1000)).toISOString();
      for (const x of xs) budgetChangeRows.push({ recordedAt: at, ...x, isTest: t });
    },
  };

  // Ticket #13: Edit budget saves, dated lines, the app's HubSpot marks and held HubSpot changes.
  // Same rules as save_budget_edit(): the stale check first, then everything or nothing.
  const editRows: (BudgetEdit & { isTest: boolean })[] = [];
  const lineRows: (StoredBudgetLine & { isTest: boolean })[] = [];
  const markRows: (HubspotMark & { isTest: boolean })[] = [];
  const heldRows: (HeldChange & { isTest: boolean })[] = [];
  const strip = <T extends { isTest: boolean }>({ isTest: _, ...r }: T) => structuredClone(r);
  const budgetEdits: BudgetEditStore = {
    save: async (i) => {
      const t = await testMode();
      const c = clients.get(i.clientId);
      if (!c) throw new Error("No such client");
      const stale: StaleBudget["now"] = [];
      if (i.expectTotal !== undefined && (c.totalBudget ?? null) !== (i.expectTotal ?? null)) stale.push({ field: "total", now: c.totalBudget ?? null });
      for (const e of i.expectDeals) {
        const d = deals.get(e.dealId);
        if ((d?.monthlyBudget ?? null) !== (e.budget ?? null)) stale.push({ field: "channel", dealId: e.dealId, now: d?.monthlyBudget ?? null });
      }
      if (stale.length) throw new StaleBudget(stale);
      const at = new Date((tick += 1000)).toISOString();
      if (i.apply) {
        if (i.totalAfter !== null) clients.set(c.id, { ...c, totalBudget: i.totalAfter });
        for (const ch of i.channels) deals.set(ch.dealId, { ...deals.get(ch.dealId)!, monthlyBudget: ch.after });
        for (const b of i.budgetChanges) budgetChangeRows.push({ ...b, source: "app", recordedAt: at, isTest: t });
        for (const set of i.lineSets) {
          for (let k = lineRows.length - 1; k >= 0; k--) if (lineRows[k].dealId === set.dealId && lineRows[k].month === set.month) lineRows.splice(k, 1);
          for (const l of set.lines) lineRows.push({ ...l, dealId: set.dealId, month: set.month, savedAt: at, isTest: t });
        }
      }
      let id = i.editId;
      if (id === undefined) {
        id = editRows.length + 1;
        editRows.push({
          id,
          clientId: c.id,
          mode: i.mode,
          dealId: i.dealId,
          effectiveFrom: i.effectiveFrom,
          status: i.status,
          resolvedFrom: null,
          reason: i.reason,
          clientApproved: i.clientApproved,
          big: i.big,
          totalBefore: i.totalBefore,
          totalAfter: i.totalAfter,
          channels: structuredClone(i.channels),
          lines: structuredClone(i.lines ?? null),
          hubspotResult: i.hubspotResult,
          error: i.error,
          actorId: i.actor.id,
          actorName: i.actor.name,
          createdAt: at,
          resolvedAt: null,
          isTest: t,
        });
      } else {
        const e = editRows.find((r) => r.id === id)!;
        const done = ["written", "not_written", "cancelled"].includes(i.status);
        if (done && (e.status === "failed" || e.status === "scheduled")) e.resolvedFrom = e.status;
        if (done) e.resolvedAt = at;
        Object.assign(e, { status: i.status, hubspotResult: i.hubspotResult, error: i.error });
      }
      for (const l of i.log) {
        log.push({
          id: nextLogId(),
          at,
          source: i.system ? "system" : "app",
          actorId: i.actor.id,
          actorName: i.actor.name,
          kind: "budget",
          action: "changed",
          subject: l.subject,
          scopeLabel: l.scopeLabel,
          clientId: c.id,
          before: l.before ?? null,
          after: l.after ?? null,
          reason: i.reason,
          settingKey: null,
          settingTarget: null,
          restoresId: null,
          restoredById: null,
          hubspotResult: i.hubspotResult,
        });
      }
      return id;
    },
    list: async (f = {}) => {
      const t = await testMode();
      return editRows.filter((r) => r.isTest === t && (!f.clientId || r.clientId === f.clientId) && (!f.statuses || f.statuses.includes(r.status))).map(strip).reverse();
    },
    get: async (id) => {
      const t = await testMode();
      const r = editRows.find((x) => x.id === id && x.isTest === t);
      return r ? strip(r) : null;
    },
    lines: async (month) => {
      const t = await testMode();
      return lineRows.filter((l) => l.isTest === t && l.month === month).map(strip).sort((a, b) => a.start.localeCompare(b.start));
    },
    marks: async () => {
      const t = await testMode();
      return markRows.filter((m) => m.isTest === t).map(strip);
    },
    addMarks: async (ms) => {
      const t = await testMode();
      return ms.map((m) => {
        const id = markRows.length + 1 + Math.floor(Math.random() * 1e6);
        markRows.push({ ...m, id, createdAt: new Date(tick).toISOString(), isTest: t });
        return id;
      });
    },
    removeMarks: async (ids) => {
      for (let k = markRows.length - 1; k >= 0; k--) if (ids.includes(markRows[k].id)) markRows.splice(k, 1);
    },
    held: async (f = {}) => {
      const t = await testMode();
      return heldRows.filter((h) => h.isTest === t && (!f.status || h.status === f.status)).map(strip);
    },
    addHeld: async (h) => {
      const t = await testMode();
      const row: HeldChange & { isTest: boolean } = {
        ...h,
        conflictEditId: h.conflictEditId ?? null,
        id: heldRows.length + 1,
        status: "waiting",
        escalatedAt: null,
        reminders: 0,
        lastRemindedAt: null,
        resolvedBy: null,
        reason: null,
        resolvedAt: null,
        createdAt: clock.now.toISOString(),
        isTest: t,
      };
      heldRows.push(row);
      return strip(row);
    },
    updateHeld: async (id, patch, o = {}) => {
      const t = await testMode();
      const i = heldRows.findIndex((h) => h.id === id && h.isTest === t && (!o.whileWaiting || h.status === "waiting"));
      if (i < 0) return null;
      heldRows[i] = { ...heldRows[i], ...Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) };
      return strip(heldRows[i]);
    },
  };

  const testWindsor: TestWindsorStore = {
    list: async () => connectedLater.map((a) => ({ ...a })),
    connect: async (a) => {
      if (!connectedLater.some((x) => x.connector === a.connector && x.accountId === a.accountId)) connectedLater.push({ ...a, connectedAt: clock.now.toISOString() });
    },
    clear: async () => void connectedLater.splice(0),
  };

  const metricStore: MetricStore = {
    upsert: async (rows) => {
      const t = await testMode();
      for (const r of rows) metrics.set(`${t}|${r.accountId}|${r.date}|${r.level}|${r.entityId}`, { ...r, loadedAt: clock.now.toISOString(), isTest: t });
      return rows.length;
    },
    newestDates: async (ids) => {
      const t = await testMode();
      const out: Record<string, string | null> = {};
      for (const id of ids) {
        const ds = [...metrics.values()].filter((m) => m.isTest === t && m.accountId === id).map((m) => m.date).sort();
        out[id] = ds.at(-1) ?? null;
      }
      return out;
    },
    forClient: async (clientId, from) => {
      const t = await testMode();
      return [...metrics.values()].filter((m) => m.isTest === t && m.clientId === clientId && m.date >= from).map(({ isTest: _, ...m }) => m);
    },
    spendByAccount: async (from) => {
      const t = await testMode();
      const sums = new Map<string, { accountId: string; spend: number; loadedAt: string | null }>();
      for (const m of metrics.values()) {
        if (m.isTest !== t || m.level !== "campaign" || m.date < from) continue;
        const prev = sums.get(m.accountId) ?? { accountId: m.accountId, spend: 0, loadedAt: null };
        prev.spend = Math.round((prev.spend + m.spend) * 100) / 100;
        if (!prev.loadedAt || m.loadedAt > prev.loadedAt) prev.loadedAt = m.loadedAt;
        sums.set(m.accountId, prev);
      }
      return [...sums.values()];
    },
    dailySpend: async (from, clientId) => {
      const t = await testMode();
      const sums = new Map<string, { clientId: string; channel: string; date: string; spend: number }>();
      for (const m of metrics.values()) {
        if (m.isTest !== t || m.level !== "campaign" || m.date < from || (clientId && m.clientId !== clientId)) continue;
        const k = `${m.clientId}|${m.channel}|${m.date}`;
        const prev = sums.get(k) ?? { clientId: m.clientId, channel: m.channel, date: m.date, spend: 0 };
        prev.spend = Math.round((prev.spend + m.spend) * 100) / 100;
        sums.set(k, prev);
      }
      return [...sums.values()];
    },
    campaignSpend: async (from, dealIds) => {
      const t = await testMode();
      const sums = new Map<string, { dealId: string; campaignId: string; campaignName: string; date: string; spend: number }>();
      for (const m of metrics.values()) {
        if (m.isTest !== t || m.level !== "campaign" || m.date < from || (dealIds && !dealIds.includes(m.dealId))) continue;
        const k = `${m.dealId}|${m.campaignId}|${m.date}`;
        const prev = sums.get(k) ?? { dealId: m.dealId, campaignId: m.campaignId, campaignName: m.campaignName, date: m.date, spend: 0 };
        prev.spend = Math.round((prev.spend + m.spend) * 100) / 100;
        sums.set(k, prev);
      }
      return [...sums.values()];
    },
    kpiFigures: async (from, clientId) => {
      const t = await testMode();
      return kpiDays(
        [...metrics.values()]
          .filter((m) => m.isTest === t && m.level === "campaign" && m.date >= from && (!clientId || m.clientId === clientId))
          .map((m) => ({ clientId: m.clientId, channel: m.channel, date: m.date, spend: m.spend, impressions: m.impressions, clicks: m.clicks, conversions: m.conversions, conversionValue: m.conversionValue, budgetLostImpressionShare: m.budgetLostImpressionShare, frequency: m.frequency })),
      );
    },
    windowTotals: async (from, to, clientId) => {
      const t = await testMode();
      return addUpEntities([...metrics.values()].filter((m) => m.isTest === t && m.date >= from && m.date <= to && (!clientId || m.clientId === clientId)).sort((a, b) => a.date.localeCompare(b.date)));
    },
  };

  const kpiStore: KpiStore = {
    list: async () => {
      const t = await testMode();
      return [...kpiSetups.values()].filter((x) => x.isTest === t).map(({ isTest: _, ...x }) => structuredClone(x));
    },
    save: async ({ setup, actor, reason, log: lines }) => {
      const t = await testMode();
      if (lines.length && !reason.trim()) throw new Error("reason required");
      kpiSetups.set(setup.clientId, { ...structuredClone(setup), isTest: t });
      return lines.map((l) => {
        const entry: ChangeEntry = {
          id: log.length + 1,
          at: new Date((tick += 60_000)).toISOString(),
          source: "app",
          actorId: actor?.id ?? null,
          actorName: actor?.name ?? "System",
          kind: "kpi",
          action: "changed",
          subject: l.subject,
          scopeLabel: l.scopeLabel,
          clientId: setup.clientId,
          before: l.before,
          after: l.after,
          reason,
          settingKey: null,
          settingTarget: null,
          restoresId: null,
          restoredById: null,
        };
        log.push(entry);
        return entry;
      });
    },
  };

  const feedStore: FeedStore = {
    list: async () => {
      const t = await testMode();
      return [...feeds.values()].filter((f) => f.isTest === t).map(({ isTest: _, ...f }) => f);
    },
    save: async (f) => {
      const t = await testMode();
      feeds.set(`${t}|${f.clientId}|${f.channel}`, { ...f, isTest: t });
    },
  };

  const alertStore: AlertStore = {
    open: async (a) => {
      const t = await testMode();
      const existing = alerts.find(
        (x) => x.isTest === t && x.clientId === a.clientId && x.channel === a.channel && (x.accountId ?? null) === (a.accountId ?? null) && x.type === a.type && x.status !== "closed",
      );
      if (existing) {
        Object.assign(existing, {
          detail: a.detail,
          title: a.title,
          accountManager: a.accountManager,
          route: a.route ?? "immediate",
          severity: a.severity ?? "high",
          lastSeenAt: clock.now.toISOString(),
          timesSeen: existing.timesSeen + 1,
        });
        return { alert: strip(existing), created: false };
      }
      const alert: Alert & { isTest: boolean } = {
        id: alerts.length + 1,
        ref: `${a.prefix}-${++alertSeq}`,
        type: a.type,
        clientId: a.clientId,
        channel: a.channel,
        accountId: a.accountId ?? null,
        accountManager: a.accountManager,
        title: a.title,
        detail: a.detail,
        status: "open",
        route: a.route ?? "immediate",
        severity: a.severity ?? "high",
        openedAt: clock.now.toISOString(),
        lastSeenAt: clock.now.toISOString(),
        timesSeen: 1,
        knownAt: null,
        knownBy: null,
        knownNote: null,
        remindOn: null,
        reminders: 0,
        lastRemindedAt: null,
        escalatedAt: null,
        closedAt: null,
        closedReason: null,
        closedBy: null,
        isTest: t,
      };
      alerts.push(alert);
      return { alert: strip(alert), created: true };
    },
    close: async (q) => {
      const t = await testMode();
      const a = alerts.find((x) => x.isTest === t && x.clientId === q.clientId && x.channel === q.channel && x.type === q.type && x.status !== "closed");
      if (!a) return null;
      Object.assign(a, { status: "closed", closedAt: clock.now.toISOString(), closedReason: q.reason });
      return strip(a);
    },
    closeById: async (id, q) => {
      const t = await testMode();
      const a = alerts.find((x) => x.isTest === t && x.id === id && x.status !== "closed");
      if (!a) return null;
      Object.assign(a, { status: "closed", closedAt: clock.now.toISOString(), closedReason: q.reason, closedBy: q.by });
      return strip(a);
    },
    markKnown: async (id, q) => {
      const t = await testMode();
      const a = alerts.find((x) => x.isTest === t && x.id === id && x.status === "open");
      if (!a) return null;
      if (!q.note.trim()) throw new Error("note required");
      Object.assign(a, { status: "known", knownAt: clock.now.toISOString(), knownBy: q.by, knownNote: q.note, remindOn: q.remindOn });
      return strip(a);
    },
    markEscalated: async (id) => {
      const t = await testMode();
      const a = alerts.find((x) => x.isTest === t && x.id === id && x.status !== "closed");
      if (!a) return null;
      a.escalatedAt = a.escalatedAt ?? clock.now.toISOString();
      return strip(a);
    },
    remind: async (id, q) => {
      const t = await testMode();
      const a = alerts.find((x) => x.isTest === t && x.id === id && x.status === "known");
      if (!a) return null;
      const now = clock.now.toISOString();
      Object.assign(a, { status: "open", remindOn: null, reminders: a.reminders + 1, lastRemindedAt: now, escalatedAt: a.escalatedAt ?? (q.escalated ? now : null) });
      return strip(a);
    },
    get: async (id) => {
      const t = await testMode();
      const a = alerts.find((x) => x.isTest === t && x.id === id);
      return a ? strip(a) : null;
    },
    list: async (f = {}) => {
      const t = await testMode();
      const statuses = f.status === undefined ? null : Array.isArray(f.status) ? f.status : [f.status];
      return alerts
        .filter((a) => a.isTest === t && (!statuses || statuses.includes(a.status)) && (!f.clientId || a.clientId === f.clientId))
        .map(strip)
        .reverse();
    },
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

  // Ticket #23: the paused flag, problem reports and outside health checks.
  const state: SystemState = { paused: false, pausedAt: null, pausedById: null, pausedByName: null, pausedInTestMode: false, keys: [], signedOutBefore: null, resumedAt: null, resumedByName: null, testFaults: [] };
  const sessionsEnded: string[] = [];
  const systemState: SystemStateStore = {
    get: async () => structuredClone(state),
    pause: async (i) => (Object.assign(state, { paused: true, pausedAt: i.at, pausedById: i.by.id, pausedByName: i.by.name, pausedInTestMode: i.testMode, keys: i.keys }), structuredClone(state)),
    resume: async (i) => (Object.assign(state, { paused: false, resumedAt: i.at, resumedByName: i.by.name, keys: i.keys }), structuredClone(state)),
    signOutEveryone: async (at) => {
      state.signedOutBefore = at;
      sessionsEnded.push(at);
      return 3;
    },
    setTestFaults: async (f) => void (state.testFaults = [...f]),
  };
  const reports: ProblemReport[] = [];
  const problemReports: ProblemReportStore = {
    add: async (r) => {
      const id = reports.length + 1;
      const row: ProblemReport = { ...structuredClone(r), id, ref: `REQ-${String(id).padStart(4, "0")}`, createdAt: clock.now.toISOString(), routerStatus: null, isTest: await testMode() };
      reports.push(row);
      return structuredClone(row);
    },
    setRouterStatus: async (id, status) => void (reports.find((r) => r.id === id)!.routerStatus = status),
    list: async (limit = 20) => {
      const t = await testMode();
      return reports.filter((r) => r.isTest === t).reverse().slice(0, limit).map((r) => structuredClone(r));
    },
  };
  const checkRows: HealthCheckRow[] = [];
  const healthChecks: HealthCheckStore = {
    latest: async () => {
      const t = await testMode();
      const seen = new Set<string>();
      return [...checkRows]
        .filter((r) => r.isTest === t)
        .sort((a, b) => Date.parse(b.checkedAt) - Date.parse(a.checkedAt))
        .filter((r) => (seen.has(r.checkName) ? false : (seen.add(r.checkName), true)));
    },
    record: async (r) => void checkRows.push({ checkName: r.checkName, status: r.status, detail: r.detail, data: r.data ?? null, checkedAt: r.checkedAt ?? clock.now.toISOString(), isTest: await testMode() }),
  };
  const dbSize = { bytes: 40 * 1024 ** 2 as number | null };
  // Ticket #16: Extras (removed ones kept with removedAt) and test mode's clock.
  const extraRows: (Extra & { isTest: boolean; removedAt: string | null })[] = [];
  const extraLog = (e: Omit<ChangeEntry, "id" | "at" | "settingKey" | "settingTarget" | "restoresId" | "restoredById">): ChangeEntry => {
    const entry: ChangeEntry = { id: nextLogId(), at: new Date((tick += 60_000)).toISOString(), settingKey: null, settingTarget: null, restoresId: null, restoredById: null, ...e };
    log.push(entry);
    return entry;
  };
  const extras: ExtraStore = {
    markReported: async (ids, at) => {
      for (const x of extraRows) if (ids.includes(x.id)) x.endedReportedAt = at;
    },
    list: async (from) => {
      const t = await testMode();
      return extraRows
        .filter((x) => x.isTest === t && !x.removedAt && x.end >= from)
        .sort((a, b) => a.start.localeCompare(b.start))
        .map(({ isTest: _, removedAt: __, ...x }) => ({ ...x }));
    },
    save: async (x) => {
      if (!x.reason.trim()) throw new Error("reason required");
      const deal = deals.get(x.dealId);
      if (!deal) throw new Error("No such channel deal");
      const client = clients.get(deal.clientId)!;
      const old = x.id ? extraRows.find((r) => r.id === x.id && r.dealId === x.dealId && !r.removedAt) : undefined;
      if (x.id && !old) throw new Error("No such Extra");
      if (old?.endedAt) throw new Error("This Extra has ended, so it can't be changed");
      if (!x.remove && !x.campaigns.length) throw new Error("Pick at least one campaign that runs this flight");
      const before = old ? { name: old.name, amount: old.amount, start: old.start, end: old.end } : null;
      let after: unknown = null;
      if (x.remove && old) old.removedAt = new Date(tick).toISOString();
      else if (old) {
        Object.assign(old, { name: x.name, amount: x.amount, start: x.start, end: x.end, reason: x.reason, clientApproved: old.clientApproved || x.clientApproved, campaigns: x.campaigns });
        after = { name: old.name, amount: old.amount, start: old.start, end: old.end, clientApproved: old.clientApproved };
      } else {
        const row = { id: randomUUID(), dealId: x.dealId, name: x.name, amount: x.amount, start: x.start, end: x.end, reason: x.reason, clientApproved: x.clientApproved, campaigns: x.campaigns, createdAt: new Date(tick).toISOString(), endedAt: null, endedSpent: null, endedUnspent: null, endedReportedAt: null, isTest: deal.isTest, removedAt: null };
        extraRows.push(row);
        after = { name: row.name, amount: row.amount, start: row.start, end: row.end, clientApproved: row.clientApproved };
      }
      return extraLog({ source: "app", actorId: x.actor.id, actorName: x.actor.name, kind: "extra", action: x.remove ? "removed" : "changed", subject: x.subject, scopeLabel: "Extra", clientId: client.id, before, after, reason: x.reason });
    },
    end: async (e) => {
      const x = extraRows.find((r) => r.id === e.id && !r.removedAt && !r.endedAt);
      if (!x) return false;
      const deal = deals.get(x.dealId)!;
      const client = clients.get(deal.clientId)!;
      Object.assign(x, { endedAt: new Date(tick).toISOString(), endedSpent: e.spent, endedUnspent: e.unspent });
      extraLog({ source: "system", actorId: null, actorName: "System", kind: "extra", action: "changed", subject: e.subject, scopeLabel: "Extra", clientId: client.id, before: { name: x.name, amount: x.amount, start: x.start, end: x.end }, after: { ended: true, spent: e.spent, unspent: e.unspent }, reason: e.line });
      return true;
    },
  };
  let testToday: string | null = null;
  const testClock: TestClockStore = {
    get: async () => testToday,
    set: async (d) => {
      testToday = d;
    },
  };

  const slackPostRows: (SlackPost & { testMode: boolean })[] = [];
  const slackPosts: SlackPostStore = {
    claim: async (q) => {
      const t = await testMode();
      if (slackPostRows.some((r) => r.kind === q.kind && r.day === q.day && r.testMode === t)) return false;
      slackPostRows.push({ kind: q.kind, day: q.day, testMode: t, channel: q.channel, ts: null, claimedAt: clock.now.toISOString(), postedAt: null });
      return true;
    },
    posted: async (q) => {
      const t = await testMode();
      const r = slackPostRows.find((x) => x.kind === q.kind && x.day === q.day && x.testMode === t);
      if (r) Object.assign(r, { ts: q.ts, postedAt: clock.now.toISOString() });
    },
    release: async (q) => {
      const t = await testMode();
      const i = slackPostRows.findIndex((x) => x.kind === q.kind && x.day === q.day && x.testMode === t && !x.postedAt);
      if (i >= 0) slackPostRows.splice(i, 1);
    },
    last: async (kind) => {
      const t = await testMode();
      return [...slackPostRows].filter((r) => r.kind === kind && r.testMode === t && r.postedAt).sort((a, b) => b.postedAt!.localeCompare(a.postedAt!))[0] ?? null;
    },
    clearTest: async () => {
      for (let i = slackPostRows.length - 1; i >= 0; i--) if (slackPostRows[i].testMode) slackPostRows.splice(i, 1);
    },
  };

  const reporter: ErrorReporter = { report: (error, ctx) => void errors.push({ error, ctx }) };

  return {
    stores: {
      settingsStore,
      changeLog,
      clients: clientStore,
      deals: dealStore,
      runs: runStore,
      errors: reporter,
      testMode,
      outboundLog,
      testSeed,
      linkedAccounts,
      metrics: metricStore,
      feeds: feedStore,
      alerts: alertStore,
      now: () => clock.now,
      sleep: async () => {},
      hubspotSync,
      testPortal,
      windsorAccounts,
      testWindsor,
      budgetChanges,
      kpis: kpiStore,
      budgetEdits,
      systemState,
      problemReports,
      healthChecks,
      databaseSize: async () => dbSize.bytes,
      extras,
      testClock,
      slackPosts,
    },
    slackPostRows,
    state,
    sessionsEnded,
    reports,
    checkRows,
    dbSize,
    extraRows,
    /** Move the test clock (for the 30-hour stale rule). */
    clock,
    metricRows: metrics,
    alertRows: alerts,
    kpiSetups,
    portal,
    linkRows: links,
    windsorRows,
    connectedLater,
    log,
    calls,
    deals,
    clientsById: clients,
    runs,
    errors,
    addClient(c: { name: string; sizeBand: SizeBand | null; channels: Channel[]; isTest?: boolean; accountManager?: string | null }) {
      const client: Client = { id: randomUUID(), isTest: true, ...c };
      clients.set(client.id, client);
      return client;
    },
  };
}
