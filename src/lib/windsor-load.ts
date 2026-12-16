import { PERFORMANCE_MAX, REQUIRED_FIELDS, type LoadLevel } from "./windsor";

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
export function checkResponse(status: number, body: unknown, level: LoadLevel): { ok: true; rows: Row[] } | ({ ok: false } & CheckFailure) {
  if (status < 200 || status >= 300) return { ok: false, kind: "connection", reason: `Windsor answered with an error (HTTP ${status}).` };
  if (isOverQuotaPlaceholder(body)) {
    return { ok: false, kind: "over_quota", reason: "Windsor is over its plan's data limit and sent a placeholder row of zeros instead of figures." };
  }
  const rows = (body as { data?: unknown })?.data;
  if (!Array.isArray(rows) || rows.length === 0) return { ok: false, kind: "empty", reason: "Windsor sent no rows at all." };
  const missing = REQUIRED_FIELDS[level].filter((f) => (rows as Row[]).some((r) => !(f in r) || r[f] === null || r[f] === ""));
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
export const accountCurrency = (rows: Row[], accountId: string): string | null =>
  (rows.find((r) => String(r.account_id) === accountId)?.account_currency_code as string | undefined) ?? null;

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
  adId: string | null;
  adName: string | null;
  currency: string;
  spend: number;
  impressions: number;
  clicks: number;
  conversions: number;
  conversionValue: number;
  budgetLostImpressionShare: number | null;
  dailyBudget: number | null;
};

const n = (v: unknown) => (v === null || v === undefined || v === "" ? 0 : Number(v));
const cents = (v: number) => Math.round(v * 100) / 100;

/**
 * Turn Windsor rows into stored rows, keyed account + day + level + entity. Rows with
 * the same key are added together (so a key appears once and a re-run overwrites it).
 * Google's budget_amount is for the requested date range, so it's divided by the
 * range's days to give a daily budget. Performance Max is kept at campaign level only.
 */
export function toMetricRows(
  rows: Row[],
  o: { level: LoadLevel; dealId: string; clientId: string; channel: string; accountId: string; rangeDays: number },
): MetricRow[] {
  const out = new Map<string, MetricRow>();
  for (const r of rows) {
    if (String(r.account_id) !== o.accountId) continue;
    const campaignType = (r.campaign_type as string | undefined) ?? null;
    if (o.level !== "campaign" && campaignType === PERFORMANCE_MAX) continue;
    const entityId = String(o.level === "campaign" ? r.campaign_id : o.level === "ad_group" ? r.ad_group_id : r.ad_id);
    const key = `${r.date}|${entityId}`;
    const prev = out.get(key);
    const budget = r.budget_amount === undefined || r.budget_amount === null ? null : cents(n(r.budget_amount) / Math.max(1, o.rangeDays));
    const isLost = r.search_budget_lost_impression_share;
    const row: MetricRow = {
      dealId: o.dealId,
      clientId: o.clientId,
      channel: o.channel,
      accountId: o.accountId,
      date: String(r.date),
      level: o.level,
      entityId,
      campaignId: String(r.campaign_id),
      campaignName: String(r.campaign ?? ""),
      campaignType,
      campaignStatus: (r.campaign_status as string | undefined) ?? null,
      adGroupId: o.level === "campaign" ? null : String(r.ad_group_id),
      adGroupName: o.level === "campaign" ? null : ((r.ad_group_name as string | undefined) ?? null),
      adId: o.level === "ad" ? String(r.ad_id) : null,
      adName: o.level === "ad" ? ((r.ad_name as string | undefined) ?? null) : null,
      currency: String(r.account_currency_code ?? ""),
      spend: cents((prev?.spend ?? 0) + n(r.spend)),
      impressions: (prev?.impressions ?? 0) + n(r.impressions),
      clicks: (prev?.clicks ?? 0) + n(r.clicks),
      conversions: cents((prev?.conversions ?? 0) + n(r.conversions)),
      conversionValue: cents((prev?.conversionValue ?? 0) + n(r.conversion_value)),
      budgetLostImpressionShare: isLost === undefined || isLost === null ? null : Number(isLost),
      dailyBudget: budget,
    };
    out.set(key, row);
  }
  return [...out.values()];
}

export type FeedState = "ok" | "no_data" | "needs_setup_currency";

export type FeedLabel = { label: "Up to date" | "Out of date" | "Needs setup: currency" | "Waiting for data"; tone: "on-track" | "critical" | "over" | "neutral"; outOfDate: boolean };

/**
 * What a screen shows for a client channel's figures. A failed check, or a last good
 * load older than the stale threshold (say the 6:00 load didn't run), is "Out of date".
 */
export function feedLabel(feed: { state: FeedState; lastGoodAt: string | null } | null | undefined, now: Date): FeedLabel {
  if (!feed) return { label: "Waiting for data", tone: "neutral", outOfDate: false };
  if (feed.state === "needs_setup_currency") return { label: "Needs setup: currency", tone: "over", outOfDate: false };
  const old = !feed.lastGoodAt || now.getTime() - Date.parse(feed.lastGoodAt) > STALE_AFTER_HOURS * 3_600_000;
  if (feed.state === "no_data" || old) return { label: "Out of date", tone: "critical", outOfDate: true };
  return { label: "Up to date", tone: "on-track", outOfDate: false };
}

/** Within 1% or $1, whichever is larger (AC-02). */
export const matchesWithin = (a: number, b: number) => Math.abs(a - b) <= Math.max(1, Math.abs(b) * 0.01);
