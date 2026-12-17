import { CAMPAIGN_ONLY_TYPES, CHANNEL_REQUIRED, type LoadLevel, type ProfiledChannel } from "./windsor";
import { NO_DATA_ESCALATE_AFTER_HOURS } from "./alert-level";

// The rules of the Windsor daily load (F-14, AC-01 to AC-03), as plain functions so
// they're tested without a database. src/server/windsor/daily-load.ts runs them.

/** Figures older than this are "out of date" everywhere (settings inventory: stale threshold 30 h). */
export const STALE_AFTER_HOURS = 30;

/** Days reloaded before yesterday, for late corrections. */
export const RELOAD_DAYS = 2;

export const addDays = (d: string, n: number) => {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};

export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;

/** Today's date in Melbourne, where the team works and the 6:00 load runs. */
export function melbourneToday(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Melbourne", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/**
 * The days a load asks for: yesterday plus the 2 days before. An account with nothing
 * loaded yet this month is filled from the 1st, so month-to-date spend is complete.
 */
export function loadWindow(today: string, newestLoaded: (string | null)[]): { from: string; to: string; yesterday: string } {
  const yesterday = addDays(today, -1);
  const usual = addDays(yesterday, -RELOAD_DAYS);
  const monthStart = `${yesterday.slice(0, 8)}01`;
  const needsBackfill = newestLoaded.some((d) => d === null || d < monthStart);
  return { from: needsBackfill && monthStart < usual ? monthStart : usual, to: yesterday, yesterday };
}

/** Days of campaign figures KPIs need: a 7-day window, the 4 weeks before it, and the days in a row (ticket #17), with room to spare. */
export const KPI_HISTORY_DAYS = 45;

/**
 * Where a load's campaign-level request starts (ticket #17): an account with nothing loaded
 * yet is filled back KPI_HISTORY_DAYS, so its KPIs have their previous 4-week average from
 * the first morning. Ad group and ad levels keep the normal window.
 */
export function campaignFrom(window: { from: string; yesterday: string }, newestLoaded: (string | null)[]): string {
  const history = addDays(window.yesterday, -(KPI_HISTORY_DAYS - 1));
  return newestLoaded.some((d) => d === null) && history < window.from ? history : window.from;
}

/** Days of ad group and ad figures the winners scan needs (ticket #18): up to 6 days since Monday, plus its 14 days. */
export const WINNERS_HISTORY_DAYS = 21;

/**
 * Where a load's ad group and ad requests start (ticket #18): an account with nothing loaded
 * yet is filled back WINNERS_HISTORY_DAYS, so the Monday scan has its 14 days at every level.
 */
export function lowerFrom(window: { from: string; yesterday: string }, newestLoaded: (string | null)[]): string {
  const history = addDays(window.yesterday, -(WINNERS_HISTORY_DAYS - 1));
  return newestLoaded.some((d) => d === null) && history < window.from ? history : window.from;
}

export type CheckFailure = {
  kind: "connection" | "empty" | "over_quota" | "fields" | "missing_account" | "stale";
  /** Plain words, shown on the alert and in Slack. */
  reason: string;
};

type Row = Record<string, unknown>;

const isZeroish = (v: unknown) => v === undefined || v === null || v === "" || v === 0 || v === "0";
const PLAN_MESSAGE = /quota|limit|plan|upgrade|exceeded/i;

/**
 * Windsor's over-quota answer is HTTP 200 with one row of zeros and a plan message
 * (or a top-level message). Taken at face value it would read as $0 spend, so it is
 * caught before anything is calculated.
 */
export function isOverQuotaPlaceholder(body: unknown): boolean {
  const b = body as { data?: Row[]; message?: unknown; error?: unknown } | null;
  if (typeof b?.message === "string" && PLAN_MESSAGE.test(b.message)) return true;
  if (typeof b?.error === "string" && PLAN_MESSAGE.test(b.error)) return true;
  const rows = Array.isArray(b?.data) ? b!.data : [];
  if (rows.some((r) => typeof r.message === "string" && PLAN_MESSAGE.test(r.message))) return true;
  return rows.length === 1 && isZeroish(rows[0].account_id) && ["spend", "impressions", "clicks"].every((k) => isZeroish(rows[0][k]));
}

/** Whether Windsor asked us to slow down (HTTP 429 or its retry_later answer). */
export function isRetryLater(status: number, body: unknown): boolean {
  if (status === 429) return true;
  return /retry_later/i.test(typeof body === "string" ? body : JSON.stringify(body ?? ""));
}

/** The checks on the whole response, before anything is calculated. */
export function checkResponse(
  status: number,
  body: unknown,
  level: LoadLevel,
  channel: ProfiledChannel = "google_ads",
): { ok: true; rows: Row[] } | ({ ok: false } & CheckFailure) {
  if (status < 200 || status >= 300) return { ok: false, kind: "connection", reason: `Windsor answered with an error (HTTP ${status}).` };
  if (isOverQuotaPlaceholder(body)) {
    return { ok: false, kind: "over_quota", reason: "Windsor is over its plan's data limit and sent a placeholder row of zeros instead of figures." };
  }
  const rows = (body as { data?: unknown })?.data;
  if (!Array.isArray(rows) || rows.length === 0) return { ok: false, kind: "empty", reason: "Windsor sent no rows at all." };
  // Windsor also lists campaign-only types (Performance Max, Smart+) at ad group and ad level,
  // with no ad group or ad id. They're kept at campaign level only, so they don't fail the check.
  const checked =
    level === "campaign"
      ? (rows as Row[])
      : (rows as Row[]).filter((r) => !(CAMPAIGN_ONLY_TYPES as readonly (string | null)[]).includes(toCommonRow(channel, r, level, 1).campaign_type));
  const missing = CHANNEL_REQUIRED[channel][level].filter((f) => checked.some((r) => !(f in r) || r[f] === null || r[f] === ""));
  if (missing.length) return { ok: false, kind: "fields", reason: `Windsor's rows are missing ${missing.join(", ")}.` };
  return { ok: true, rows: rows as Row[] };
}

const shortDate = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });

/** The per-account checks: a row for yesterday, and figures no older than the stale threshold. */
export function checkAccount(rows: Row[], accountId: string, yesterday: string): CheckFailure | null {
  const own = rows.filter((r) => String(r.account_id) === accountId);
  if (own.length === 0) return { kind: "missing_account", reason: `Windsor sent no rows for account ${accountId}.` };
  if (!own.some((r) => r.date === yesterday)) {
    const newest = own.map((r) => String(r.date)).sort().at(-1)!;
    return {
      kind: "stale",
      reason: `Windsor's newest figures for account ${accountId} are for ${shortDate(newest)}, more than ${STALE_AFTER_HOURS} hours old (nothing for ${shortDate(yesterday)}).`,
    };
  }
  return null;
}

/** The account's currency as Windsor reports it. */
export const accountCurrency = (rows: CommonRow[], accountId: string): string | null => rows.find((r) => r.account_id === accountId)?.currency ?? null;

/**
 * One Windsor row in the app's own words, whatever the channel. Each connector names its
 * fields differently (Meta's account_currency, Microsoft's currency_code, LinkedIn's
 * campaign_group_name ...); toCommonRow maps them here, so the checks and the stored rows
 * are the same for every channel.
 */
export type CommonRow = {
  date: string;
  account_id: string;
  currency: string | null;
  campaign_id: string;
  campaign: string;
  campaign_type: string | null;
  campaign_status: string | null;
  ad_group_id: string | null;
  ad_group_name: string | null;
  ad_group_status: string | null;
  ad_id: string | null;
  ad_name: string | null;
  spend: number;
  impressions: number;
  clicks: number;
  conversions: number;
  conversion_value: number | null;
  budget_lost_impression_share: number | null;
  /** The budget of the row's own level: the campaign's on a campaign row, the ad set's on an ad set row. */
  daily_budget: number | null;
  lifetime_budget: number | null;
  shared_budget_id: string | null;
  frequency: number | null;
  /** A lifetime budget's flight (first and last day), where the platform reports it. */
  budget_start: string | null;
  budget_end: string | null;
};

const n = (v: unknown) => (v === null || v === undefined || v === "" ? 0 : Number(v));
const cents = (v: number) => Math.round(v * 100) / 100;
const text = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));
const orNull = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));
/** A budget that's 0 or blank isn't set at that level (Meta sends 0 on the level without the budget). */
const budget = (v: unknown, divideBy = 1) => {
  const x = orNull(v);
  return x === null || x === 0 ? null : cents(x / divideBy);
};

/** The date part of a platform timestamp ("2026-12-01 00:00:00", "2026-12-01T00:00:00Z"), or null. */
const dateOf = (v: unknown) => {
  const t = text(v);
  return t && /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(0, 10) : null;
};

/** Split one budget figure into daily or lifetime by its mode text: anything naming TOTAL or LIFETIME is lifetime, DAY or DAILY is daily, anything else (unlimited, CBO) is none. */
function byMode(amount: number | null, mode: unknown): { daily: number | null; lifetime: number | null } {
  const m = String(mode ?? "").toUpperCase();
  if (amount === null) return { daily: null, lifetime: null };
  if (/TOTAL|LIFETIME/.test(m)) return { daily: null, lifetime: amount };
  if (/DAY|DAILY/.test(m)) return { daily: amount, lifetime: null };
  return { daily: null, lifetime: null };
}

/**
 * Map a raw Windsor row to the common shape.
 * - Google: budget_amount is the campaign's budget for the whole requested range, so it's divided by the range's days.
 * - Meta: daily budgets and ad set lifetime budgets arrive in cents and are divided by 100; Windsor documents the
 *   campaign lifetime budget in dollars, so it isn't. Conversions are purchases plus leads; value is purchase value.
 * - Microsoft: budget_amount is already the daily cap; budget_id is set when campaigns share one budget.
 *   Impression share lost to budget arrives as a percentage (0 to 100) and is stored as a share (0 to 1), like Google's.
 * - LinkedIn: the campaign level is Windsor's campaign group, the ad set level is Windsor's campaign,
 *   and the ad level is the creative. LinkedIn has no conversion value in Windsor.
 * - TikTok: campaign_budget / budget with their budget modes (daily, dynamic daily, lifetime, unlimited).
 *   Smart+ campaigns keep their automation type, so they're stored at campaign level only. A lifetime
 *   budget's flight is the ad group's schedule. Conversions are the optimisation events; value is website purchases.
 * - Pinterest: the ad group budget is daily or lifetime by ad_group_budget_type; a CBO campaign's budget is
 *   its daily or lifetime spend cap. The ad level is the pin promotion (a Pinterest ad is a promoted Pin).
 * - Reddit: a CBO campaign's budget arrives in micros (divided by 1,000,000); an ad group's is already in
 *   currency. DAILY or LIFETIME in the goal type says which. Conversions are purchases plus leads (clicks and views).
 * - ChatGPT ads: a campaign's optional daily or lifetime spend limit is its budget; ad groups have none.
 *   No currency is sent, so the row's currency is null and the currency check can't run.
 */
export function toCommonRow(channel: ProfiledChannel, r: Row, level: LoadLevel, rangeDays: number): CommonRow {
  const base = {
    date: String(r.date),
    account_id: String(r.account_id),
    spend: n(r.spend),
    impressions: n(r.impressions),
    clicks: n(r.clicks),
  };
  const below = level !== "campaign";
  if (channel === "meta") {
    return {
      ...base,
      currency: text(r.account_currency),
      campaign_id: String(r.campaign_id),
      campaign: String(r.campaign ?? ""),
      campaign_type: text(r.campaign_objective),
      campaign_status: text(r.campaign_status),
      ad_group_id: below ? text(r.adset_id) : null,
      ad_group_name: below ? text(r.adset_name) : null,
      ad_group_status: below ? text(r.adset_status) : null,
      ad_id: level === "ad" ? text(r.ad_id) : null,
      ad_name: level === "ad" ? text(r.ad_name) : null,
      conversions: n(r.actions_omni_purchase) + n(r.actions_lead),
      conversion_value: n(r.action_values_omni_purchase),
      budget_lost_impression_share: null,
      daily_budget: below ? budget(r.adset_daily_budget, 100) : budget(r.campaign_daily_budget, 100),
      lifetime_budget: below ? budget(r.adset_lifetime_budget, 100) : budget(r.campaign_lifetime_budget),
      shared_budget_id: null,
      frequency: orNull(r.frequency),
      budget_start: null,
      budget_end: null,
    };
  }
  if (channel === "microsoft") {
    const lost = orNull(r.impression_lost_to_budget_percent);
    return {
      ...base,
      currency: text(r.currency_code),
      campaign_id: String(r.campaign_id),
      campaign: String(r.campaign ?? ""),
      campaign_type: text(r.campaign_type),
      campaign_status: text(r.campaign_status),
      ad_group_id: below ? text(r.ad_group_id) : null,
      ad_group_name: below ? text(r.ad_group_name) : null,
      ad_group_status: below ? text(r.ad_group_status) : null,
      ad_id: level === "ad" ? text(r.ad_id) : null,
      ad_name: level === "ad" ? text(r.ad_title) : null,
      conversions: n(r.conversions_qualified),
      conversion_value: n(r.revenue),
      budget_lost_impression_share: lost === null ? null : Math.round(lost * 100) / 10_000,
      daily_budget: below ? null : budget(r.budget_amount),
      lifetime_budget: null,
      shared_budget_id: below ? null : text(r.budget_id),
      frequency: null,
      budget_start: null,
      budget_end: null,
    };
  }
  if (channel === "linkedin") {
    return {
      ...base,
      currency: text(r.currency),
      campaign_id: String(r.campaign_group_id),
      campaign: String(r.campaign_group_name ?? ""),
      campaign_type: null,
      campaign_status: text(r.campaign_group_status),
      ad_group_id: below ? text(r.campaign_id) : null,
      ad_group_name: below ? text(r.campaign) : null,
      ad_group_status: below ? text(r.campaign_status) : null,
      ad_id: level === "ad" ? text(r.creative_id) : null,
      ad_name: level === "ad" ? text(r.creative_name) : null,
      conversions: n(r.conversions),
      conversion_value: null,
      budget_lost_impression_share: null,
      daily_budget: below ? budget(r.campaign_daily_budget_amount) : null,
      lifetime_budget: below ? budget(r.campaign_total_budget_amount) : budget(r.campaign_group_total_budget),
      shared_budget_id: null,
      frequency: orNull(r.average_frequency),
      budget_start: null,
      budget_end: null,
    };
  }
  if (channel === "tiktok") {
    const camp = byMode(budget(r.campaign_budget), r.campaign_budget_mode);
    const group = byMode(budget(r.budget), r.ad_group_budget_mode);
    const own = below ? group : camp;
    const smartPlus = String(r.campaign_automation_type ?? "").toUpperCase() === "UPGRADED_SMART_PLUS";
    return {
      ...base,
      currency: text(r.currency),
      campaign_id: String(r.campaign_id),
      campaign: String(r.campaign ?? ""),
      campaign_type: smartPlus ? "UPGRADED_SMART_PLUS" : text(r.objective_type),
      campaign_status: text(r.campaign_operation_status),
      ad_group_id: below ? text(r.ad_group_id) : null,
      ad_group_name: below ? text(r.ad_group_name) : null,
      ad_group_status: below ? text(r.adgroup_status) : null,
      ad_id: level === "ad" ? text(r.ad_id) : null,
      ad_name: level === "ad" ? text(r.ad_name) : null,
      conversions: n(r.conversions),
      conversion_value: n(r.total_complete_payment_rate),
      budget_lost_impression_share: null,
      daily_budget: own.daily,
      lifetime_budget: own.lifetime,
      shared_budget_id: null,
      frequency: orNull(r.frequency),
      budget_start: below ? dateOf(r.schedule_start_time) : null,
      budget_end: below ? dateOf(r.schedule_end_time) : null,
    };
  }
  if (channel === "pinterest") {
    const group = String(r.ad_group_budget_type ?? "").toUpperCase() === "CBO_ADGROUP" ? { daily: null, lifetime: null } : byMode(budget(r.ad_group_budget), r.ad_group_budget_type);
    return {
      ...base,
      currency: text(r.currency),
      campaign_id: String(r.campaign_id),
      campaign: String(r.campaign_name ?? ""),
      campaign_type: text(r.campaign_objective),
      campaign_status: text(r.campaign_status),
      ad_group_id: below ? text(r.ad_group_id) : null,
      ad_group_name: below ? text(r.ad_group_name) : null,
      ad_group_status: below ? text(r.ad_group_status) : null,
      ad_id: level === "ad" ? text(r.pin_promotion_id) : null,
      ad_name: level === "ad" ? text(r.pin_promotion_name) : null,
      conversions: n(r.total_conversions),
      conversion_value: n(r.total_conversions_value),
      budget_lost_impression_share: null,
      daily_budget: below ? group.daily : budget(r.campaign_daily_spend_cap),
      lifetime_budget: below ? group.lifetime : budget(r.campaign_lifetime_spend_cap),
      shared_budget_id: null,
      frequency: orNull(r.frequency),
      budget_start: below ? null : dateOf(r.campaign_start_time),
      budget_end: below ? null : dateOf(r.campaign_end_time),
    };
  }
  if (channel === "reddit") {
    const cbo = r.campaign_is_campaign_budget_optimization === true || String(r.campaign_is_campaign_budget_optimization).toLowerCase() === "true";
    const own = below ? byMode(budget(r.ad_group_budget), r.ad_group_goal_type) : cbo ? byMode(budget(r.campaign_goal_value, 1_000_000), r.campaign_goal_type) : { daily: null, lifetime: null };
    return {
      ...base,
      currency: text(r.account_currency),
      campaign_id: String(r.campaign_id),
      campaign: String(r.campaign_name ?? ""),
      campaign_type: text(r.campaign_objective),
      campaign_status: text(r.campaign_configured_status),
      ad_group_id: below ? text(r.ad_group_id) : null,
      ad_group_name: below ? text(r.ad_group_name) : null,
      ad_group_status: below ? text(r.ad_group_configured_status) : null,
      ad_id: level === "ad" ? text(r.ad_id) : null,
      ad_name: level === "ad" ? text(r.ad_name) : null,
      conversions: n(r.conversion_purchase_clicks) + n(r.conversion_purchase_views) + n(r.conversion_lead_clicks) + n(r.conversion_lead_views),
      conversion_value: n(r.purchase_total_value),
      budget_lost_impression_share: null,
      daily_budget: own.daily,
      lifetime_budget: own.lifetime,
      shared_budget_id: null,
      frequency: orNull(r.frequency),
      budget_start: null,
      budget_end: null,
    };
  }
  if (channel === "chatgpt") {
    return {
      ...base,
      currency: null,
      campaign_id: String(r.campaign_id),
      campaign: String(r.campaign ?? ""),
      campaign_type: null,
      campaign_status: text(r.campaign_status),
      ad_group_id: below ? text(r.ad_group_id) : null,
      ad_group_name: below ? text(r.ad_group) : null,
      ad_group_status: below ? text(r.ad_group_status) : null,
      ad_id: level === "ad" ? text(r.ad_id) : null,
      ad_name: level === "ad" ? text(r.ad) : null,
      conversions: n(r.conversions),
      conversion_value: n(r.order_created_attributed_sales),
      budget_lost_impression_share: null,
      daily_budget: below ? null : budget(r.campaign_budget_daily),
      lifetime_budget: below ? null : budget(r.campaign_budget_lifetime),
      shared_budget_id: null,
      frequency: null,
      budget_start: below ? null : dateOf(r.campaign_start_time),
      budget_end: below ? null : dateOf(r.campaign_end_time),
    };
  }
  // Google Ads.
  const lost = r.search_budget_lost_impression_share;
  return {
    ...base,
    currency: text(r.account_currency_code),
    campaign_id: String(r.campaign_id),
    campaign: String(r.campaign ?? ""),
    campaign_type: text(r.campaign_type),
    campaign_status: text(r.campaign_status),
    ad_group_id: below ? text(r.ad_group_id) : null,
    ad_group_name: below ? text(r.ad_group_name) : null,
    ad_group_status: null,
    ad_id: level === "ad" ? text(r.ad_id) : null,
    ad_name: level === "ad" ? text(r.ad_name) : null,
    conversions: n(r.conversions),
    conversion_value: n(r.conversion_value),
    budget_lost_impression_share: lost === undefined || lost === null ? null : Number(lost),
    daily_budget: below || r.budget_amount === undefined || r.budget_amount === null ? null : cents(n(r.budget_amount) / Math.max(1, rangeDays)),
    lifetime_budget: null,
    shared_budget_id: null,
    frequency: null,
    budget_start: null,
    budget_end: null,
  };
}

export type MetricRow = {
  dealId: string;
  clientId: string;
  channel: string;
  accountId: string;
  date: string;
  level: LoadLevel;
  entityId: string;
  campaignId: string;
  campaignName: string;
  campaignType: string | null;
  campaignStatus: string | null;
  adGroupId: string | null;
  adGroupName: string | null;
  /** The ad group's or ad set's own status (Meta, Microsoft, LinkedIn). */
  adGroupStatus: string | null;
  adId: string | null;
  adName: string | null;
  currency: string;
  spend: number;
  impressions: number;
  clicks: number;
  conversions: number;
  /** null where the channel reports no conversion value (LinkedIn). */
  conversionValue: number | null;
  budgetLostImpressionShare: number | null;
  /** The row's own level's budget per day (campaign on campaign rows, ad set on ad set rows). */
  dailyBudget: number | null;
  /** A lifetime budget instead of (or as well as) a daily one: Meta, LinkedIn. */
  lifetimeBudget: number | null;
  /** Microsoft: campaigns with the same id share one daily budget, counted once. */
  sharedBudgetId: string | null;
  /** Average times each person saw the ads that day (Meta, LinkedIn, TikTok, Pinterest, Reddit). */
  frequency: number | null;
  /** A lifetime budget's flight, first and last day, where the platform reports it (TikTok, Pinterest, ChatGPT ads). */
  budgetStart: string | null;
  budgetEnd: string | null;
};

/**
 * Turn common rows into stored rows, keyed account + day + level + entity. Rows with
 * the same key are added together (so a key appears once and a re-run overwrites it).
 * Performance Max and TikTok Smart+ are kept at campaign level only.
 */
export function toMetricRows(
  rows: CommonRow[],
  o: { level: LoadLevel; dealId: string; clientId: string; channel: string; accountId: string },
): MetricRow[] {
  const out = new Map<string, MetricRow>();
  for (const r of rows) {
    if (r.account_id !== o.accountId) continue;
    if (o.level !== "campaign" && (CAMPAIGN_ONLY_TYPES as readonly (string | null)[]).includes(r.campaign_type)) continue;
    const entityId = String(o.level === "campaign" ? r.campaign_id : o.level === "ad_group" ? r.ad_group_id : r.ad_id);
    const key = `${r.date}|${entityId}`;
    const prev = out.get(key);
    const row: MetricRow = {
      dealId: o.dealId,
      clientId: o.clientId,
      channel: o.channel,
      accountId: o.accountId,
      date: r.date,
      level: o.level,
      entityId,
      campaignId: r.campaign_id,
      campaignName: r.campaign,
      campaignType: r.campaign_type,
      campaignStatus: r.campaign_status,
      adGroupId: o.level === "campaign" ? null : r.ad_group_id,
      adGroupName: o.level === "campaign" ? null : r.ad_group_name,
      adGroupStatus: o.level === "campaign" ? null : r.ad_group_status,
      adId: o.level === "ad" ? r.ad_id : null,
      adName: o.level === "ad" ? r.ad_name : null,
      currency: r.currency ?? "",
      spend: cents((prev?.spend ?? 0) + r.spend),
      impressions: (prev?.impressions ?? 0) + r.impressions,
      clicks: (prev?.clicks ?? 0) + r.clicks,
      conversions: cents((prev?.conversions ?? 0) + r.conversions),
      conversionValue: r.conversion_value === null ? null : cents((prev?.conversionValue ?? 0) + r.conversion_value),
      budgetLostImpressionShare: r.budget_lost_impression_share,
      dailyBudget: r.daily_budget,
      lifetimeBudget: r.lifetime_budget,
      sharedBudgetId: r.shared_budget_id,
      frequency: r.frequency,
      budgetStart: r.budget_start,
      budgetEnd: r.budget_end,
    };
    out.set(key, row);
  }
  return [...out.values()];
}

export type FeedState = "ok" | "no_data" | "needs_setup_currency";

export type FeedLabel = { label: "Up to date" | "Out of date" | "Needs setup: currency" | "Waiting for data"; tone: "on-track" | "critical" | "over" | "neutral"; outOfDate: boolean; escalated?: boolean };

/**
 * What a screen shows for a client channel's figures. A failed check, or a last good
 * load older than the stale threshold (say the 6:00 load didn't run), is "Out of date".
 * Out of date is amber (a warning) for its first day and turns red once the figures are
 * a further NO_DATA_ESCALATE_AFTER_HOURS older, so it reminds rather than shouts (alert colours, 17 Dec).
 */
export function feedLabel(feed: { state: FeedState; lastGoodAt: string | null } | null | undefined, now: Date): FeedLabel {
  if (!feed) return { label: "Waiting for data", tone: "neutral", outOfDate: false };
  if (feed.state === "needs_setup_currency") return { label: "Needs setup: currency", tone: "over", outOfDate: false };
  const old = !feed.lastGoodAt || now.getTime() - Date.parse(feed.lastGoodAt) > STALE_AFTER_HOURS * 3_600_000;
  if (feed.state === "no_data" || old) {
    const escalated = !!feed.lastGoodAt && now.getTime() - Date.parse(feed.lastGoodAt) > (STALE_AFTER_HOURS + NO_DATA_ESCALATE_AFTER_HOURS) * 3_600_000;
    return { label: "Out of date", tone: escalated ? "critical" : "over", outOfDate: true, escalated };
  }
  return { label: "Up to date", tone: "on-track", outOfDate: false };
}

/** Within 1% or $1, whichever is larger (AC-02). */
export const matchesWithin = (a: number, b: number) => Math.abs(a - b) <= Math.max(1, Math.abs(b) * 0.01);

/**
 * A channel's total daily budget on one day, from its stored rows. A budget is counted
 * where it lives: on the campaign (Google, Microsoft, Meta's Advantage campaign budget)
 * or on each ad set (Meta, LinkedIn). Microsoft campaigns on a shared budget are one
 * pool, counted once. Lifetime budgets aren't daily, so they're counted separately.
 */
export function channelDailyBudget(rows: Pick<MetricRow, "level" | "campaignId" | "dailyBudget" | "lifetimeBudget" | "sharedBudgetId">[]): {
  daily: number;
  lifetimeCount: number;
} {
  const pools = new Set<string>();
  let daily = 0;
  let lifetimeCount = 0;
  for (const c of rows.filter((r) => r.level === "campaign")) {
    if (c.sharedBudgetId) {
      if (pools.has(c.sharedBudgetId)) continue;
      pools.add(c.sharedBudgetId);
    }
    if (c.dailyBudget !== null) {
      daily += c.dailyBudget;
      continue;
    }
    const children = rows.filter((r) => r.level === "ad_group" && r.campaignId === c.campaignId && (r.dailyBudget !== null || r.lifetimeBudget !== null));
    if (children.length === 0) {
      if (c.lifetimeBudget !== null) lifetimeCount++;
      continue;
    }
    for (const g of children) {
      if (g.dailyBudget !== null) daily += g.dailyBudget;
      else lifetimeCount++;
    }
  }
  return { daily: cents(daily), lifetimeCount };
}

/** A lifetime budget's days, first to last inclusive, or null when the flight isn't known. */
export function flightDays(start: string | null, end: string | null): number | null {
  if (!start || !end || end < start) return null;
  return daysBetween(start, end);
}

/** A lifetime budget spread evenly over its flight, to the cent; null when the flight isn't known. */
export function perDayEquivalent(lifetime: number | null, start: string | null, end: string | null): number | null {
  const days = flightDays(start, end);
  return lifetime === null || days === null ? null : cents(lifetime / days);
}

/**
 * A campaign's lifetime flight from its ad groups' schedules (TikTok sets the schedule on the
 * ad group): the earliest start and the latest end. Campaign rows without their own flight
 * take it from their ad groups, so the screen can show a per-day equivalent.
 */
export function fillCampaignFlights(rows: MetricRow[]): MetricRow[] {
  return rows.map((r) => {
    if (r.level !== "campaign" || r.budgetStart || r.lifetimeBudget === null) return r;
    const kids = rows.filter((g) => g.level === "ad_group" && g.accountId === r.accountId && g.campaignId === r.campaignId && g.budgetStart && g.budgetEnd);
    if (kids.length === 0) return r;
    return { ...r, budgetStart: kids.map((k) => k.budgetStart!).sort()[0], budgetEnd: kids.map((k) => k.budgetEnd!).sort().at(-1)! };
  });
}

/**
 * Where a channel's pacing budget comes from (ticket #7, F-14, F-20). "platform": the ad
 * platform has budgets (or spend limits) set, so budget suggestions can work from them.
 * "hubspot_only": nothing is set in the platform (ChatGPT ads with no spend limit), so
 * pacing compares HubSpot's Client Channel Budget with spend and suggestions are switched
 * off for the channel ("not available for this channel").
 */
export type BudgetBasis = "platform" | "hubspot_only";

export function budgetBasis(rows: Pick<MetricRow, "level" | "campaignId" | "dailyBudget" | "lifetimeBudget" | "sharedBudgetId">[]): BudgetBasis {
  const b = channelDailyBudget(rows);
  return b.daily > 0 || b.lifetimeCount > 0 ? "platform" : "hubspot_only";
}

/** Whether budget suggestions (ticket #19) can be made for a channel's rows on one day. */
export const suggestionsAvailable = (rows: Parameters<typeof budgetBasis>[0]) => budgetBasis(rows) === "platform";

/**
 * The pacing line for a channel paced on HubSpot's budget alone: the month's budget spread
 * evenly over the month's days, against spend to date. Expected to date = budget × days
 * elapsed ÷ days in the month (the same straight line ticket #9 uses for every channel).
 */
export function hubspotPacingLine(monthlyBudget: number, spentToDate: number, throughDate: string) {
  const [y, m, d] = throughDate.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const expected = cents((monthlyBudget * d) / daysInMonth);
  return { budget: monthlyBudget, spent: cents(spentToDate), expected, daysElapsed: d, daysInMonth, ratio: expected > 0 ? spentToDate / expected : null };
}
