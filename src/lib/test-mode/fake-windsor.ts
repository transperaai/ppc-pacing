import { LATER_WINDSOR_ACCOUNTS, SEED, SEED_HISTORY_FROM, SEED_SPEND_FROM, SEED_SPEND_TO, UNLINKED_WINDSOR_ACCOUNTS, seededWindsorAccounts } from "./seed";
import { WINDSOR_CONNECTORS } from "@/lib/windsor";

// Saved fake Windsor responses for test mode, generated from the seed. The same
// request always gets the same rows: daily spend is spread over the days with a
// fixed pseudo-random pattern, then corrected so each account's total to 14 Dec is
// exactly the seeded figure (to the cent).

export type WindsorRow = {
  date: string;
  account_id: string;
  account_name: string;
  /** Kept for ticket #3's practice load; Windsor's own field is account_currency_code. */
  currency: string;
  account_currency_code: string;
  campaign_id: string;
  campaign: string;
  campaign_type: string;
  campaign_status: string;
  /** The campaign's budget for the requested date range (Windsor's meaning), not per day. */
  budget_amount: number;
  ad_group_id?: string;
  ad_group_name?: string;
  ad_id?: string;
  ad_name?: string;
  spend: number;
  impressions: number;
  clicks: number;
  conversions: number;
  conversion_value: number;
  search_budget_lost_impression_share?: number;
};

/**
 * Which saved answer test mode gives. normal: the seeded figures. empty: no rows at all.
 * over_quota: Windsor's HTTP 200 placeholder row of zeros with a plan message.
 * stale: the newest 2 days are missing (Windsor's data is behind). missing:<account>:
 * that one account has no rows. connection_failed and rate_limited are answered in
 * src/server/outbound/fakes.ts, as they are HTTP errors rather than bodies.
 */
export type FakeWindsorVariant =
  | "normal"
  | "empty"
  | "over_quota"
  | "stale"
  | "connection_failed"
  | "rate_limited"
  | `missing:${string}`
  /** Ticket #9's pacing scenarios: one account's 1–14 Dec spend set to a total (spread as the seed spreads it). */
  | `spend:${string}=${number}`
  /**
   * Ticket #17's KPI scenarios, over the 8 days to 14 Dec (so the 7-day windows to 13 and to 14 Dec
   * match): "kpi:<account>:conv=15,cpa=100" makes each window 15 conversions at a $100 CPA (spend
   * moved, not added: 1–14 Dec still totals the seeded figure); "kpi:<account>:ctr=0.75" makes the
   * click-through rate 0.75 of normal.
   */
  | `kpi:${string}:${string}`
  /** Ticket #16's time travel: one account's spend over some days after 14 Dec set to a total ("days:<account>=2026-12-15..2026-12-19:1800"). */
  | `days:${string}=${string}..${string}:${number}`;

type Account = {
  connector: string;
  accountId: string;
  accountName: string;
  currency: string;
  spendToDate: number;
  fixedDays?: Readonly<Record<string, number>>;
  campaigns: readonly string[];
};

const ACCOUNTS: Account[] = [
  ...SEED.flatMap((c) =>
    c.deals.flatMap((d) => (d.channel && d.windsor ? [{ connector: WINDSOR_CONNECTORS[d.channel], ...d.windsor }] : [])),
  ),
  ...UNLINKED_WINDSOR_ACCOUNTS,
  ...LATER_WINDSOR_ACCOUNTS,
];

/** FNV-1a: a stable number from a string. */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32: a small seeded generator, so "random" is the same every time. */
function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const cents = (n: number) => Math.round(n * 100);

const addDays = (d: string, n: number) => {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};

function days(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = new Date(`${from}T00:00:00Z`); d <= new Date(`${to}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) {
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

/**
 * Before 1 Dec (ticket #17): each day near the account's 1–14 Dec average, with its own fixed
 * pattern, so KPIs have a 4-week average. Pacing only reads from the 1st, so this changes no
 * month-to-date figure.
 */
function earlierSpend(a: Account): Map<string, number> {
  const out = new Map<string, number>();
  const avg = cents(a.spendToDate) / 14;
  const rand = rng(hash(`${a.accountId}:earlier`));
  for (const d of days(SEED_HISTORY_FROM, addDays(SEED_SPEND_FROM, -1))) out.set(d, Math.round(avg * (0.85 + rand() * 0.3)));
  return out;
}

/** The 8 days a KPI scenario reshapes: the 7-day windows to 13 and to 14 Dec. */
export const KPI_SCENARIO_DAYS = days(addDays(SEED_SPEND_TO, -7), SEED_SPEND_TO);

type KpiShape = { conv: Map<string, number> } | { ctr: number };

/** Parse "kpi:<account>:conv=15,cpa=100" or "kpi:<account>:ctr=0.75". */
function kpiShape(variant: string, accountId: string): { shape: KpiShape; fixedDays?: Record<string, number> } | null {
  const m = /^kpi:(.+):([a-z]+=[\d.]+(?:,[a-z]+=[\d.]+)*)$/.exec(variant);
  if (!m || m[1] !== accountId) return null;
  const kv = Object.fromEntries(m[2].split(",").map((p) => p.split("=")).map(([k, v]) => [k, Number(v)]));
  if (kv.ctr) return { shape: { ctr: kv.ctr } };
  if (!(kv.conv > 0) || !(kv.cpa > 0)) return null;
  // Both windows (7–13 and 8–14 Dec) hold the same totals: the first and last day match, the six between are even.
  const [first, ...rest] = KPI_SCENARIO_DAYS;
  const middle = rest.slice(0, -1);
  const last = rest.at(-1)!;
  const spendCents = Math.round(kv.conv * kv.cpa * 100);
  const midSpend = Math.floor(spendCents / 7);
  const midConv = Math.floor(kv.conv / 7);
  const fixedDays: Record<string, number> = {};
  const conv = new Map<string, number>();
  for (const d of middle) {
    fixedDays[d] = midSpend / 100;
    conv.set(d, midConv);
  }
  for (const d of [first, last]) {
    fixedDays[d] = (spendCents - midSpend * 6) / 100;
    conv.set(d, kv.conv - midConv * 6);
  }
  return { shape: { conv }, fixedDays };
}

/** The last day test mode's time travel can reach (ticket #16): figures exist to here. */
export const FAKE_SPEND_UNTIL = "2027-01-31";

/**
 * After 14 Dec (only reached by ticket #16's time travel): each day near the account's 1–14 Dec
 * average, with its own fixed pattern. `override` sets a run of days to an exact total.
 */
function laterSpend(a: Account, override?: { from: string; to: string; total: number }): Map<string, number> {
  const out = new Map<string, number>();
  const avg = cents(a.spendToDate) / 14;
  const rand = rng(hash(`${a.accountId}:later`));
  for (const d of days(addDays(SEED_SPEND_TO, 1), FAKE_SPEND_UNTIL)) out.set(d, Math.round(avg * (0.85 + rand() * 0.3)));
  if (override) {
    const run = days(override.from, override.to);
    const w = run.map((d) => out.get(d) ?? avg);
    const sum = w.reduce((s, x) => s + x, 0) || 1;
    let used = 0;
    run.forEach((d, i) => {
      const v = i === run.length - 1 ? cents(override.total) - used : Math.round((cents(override.total) * w[i]) / sum);
      used += v;
      out.set(d, v);
    });
  }
  return out;
}

/** One account's spend on one day, in dollars, as test mode's Windsor reports it (normal figures). */
export function fakeDaySpend(accountId: string, date: string): number {
  const a = ACCOUNTS.find((x) => x.accountId === accountId);
  if (!a) return 0;
  return ((date <= SEED_SPEND_TO ? dailySpend(a) : laterSpend(a)).get(date) ?? 0) / 100;
}

/** Daily spend in cents for 1–14 Dec, summing exactly to the seeded total. */
function dailySpend(a: Account): Map<string, number> {
  const all = days(SEED_SPEND_FROM, SEED_SPEND_TO);
  const fixed = a.fixedDays ?? {};
  const free = all.filter((d) => !(d in fixed));
  const fixedTotal = Object.values(fixed).reduce((s, v) => s + cents(v), 0);
  const rand = rng(hash(a.accountId));
  const weights = free.map(() => 0.75 + rand() * 0.5);
  const sum = weights.reduce((s, w) => s + w, 0);
  const target = cents(a.spendToDate) - fixedTotal;
  const out = new Map<string, number>();
  let used = 0;
  free.forEach((d, i) => {
    const v = i === free.length - 1 ? target - used : Math.round((target * weights[i]) / sum);
    used += v;
    out.set(d, v);
  });
  for (const [d, v] of Object.entries(fixed)) out.set(d, cents(v));
  return out;
}

/** Split one day's spend across campaigns, exactly, with fixed shares per account. */
function byCampaign(a: Account, dayCents: number): number[] {
  const rand = rng(hash(`${a.accountId}:campaigns`));
  const shares = a.campaigns.map((_, i) => (i === 0 ? 1.6 : 1) * (0.6 + rand() * 0.8));
  const sum = shares.reduce((s, w) => s + w, 0);
  let used = 0;
  return shares.map((w, i) => {
    const v = i === shares.length - 1 ? dayCents - used : Math.round((dayCents * w) / sum);
    used += v;
    return v;
  });
}

const campaignType = (name: string) => (/^PMax/i.test(name) ? "PERFORMANCE_MAX" : /^Shopping/i.test(name) ? "SHOPPING" : "SEARCH");
const numericId = (s: string, digits: number) => String(hash(s)).padStart(digits, "7").slice(0, digits);
const AD_GROUPS = ["Core terms", "Long tail"];
const ADS = ["Responsive ad A", "Responsive ad B"];
const META_AD_SETS = ["Broad", "Lookalike 1%"];
const META_ADS = ["Video 15s", "Carousel"];
const LINKEDIN_CREATIVES = ["Single image - Checklist", "Document ad - Guide"];

/**
 * LinkedIn's Campaign (Windsor's campaign group) per seeded account. The seed's campaign
 * names are LinkedIn ad sets (Windsor's campaigns) under it (ticket #6 scenario 2).
 */
const LINKEDIN_CAMPAIGN_GROUPS: Record<string, string> = { "508812374": "AML Compliance" };

/** Ticket #6 scenario 3: easyaml.com's Meta ad set whose budget arrives as 15000 (cents), $150.00/day. */
export const META_CENTS_SCENARIO = { accountId: "act_3076451928", campaign: "Lead Gen - AU Accountants", adSet: "AU Accountants - Broad", cents: 15000 };

/** Ticket #7 scenario 3: MUJI's TikTok campaign with a $1,500 lifetime budget over 30 days (1 to 30 Dec), $50.00 a day. */
export const TIKTOK_LIFETIME_SCENARIO = { accountId: "7301855302167", campaign: "Christmas Gifting", lifetime: 1500, start: "2026-12-01", end: "2026-12-30" };

/** TikTok Smart+ campaigns (TikTok automates their ad groups and ads): Bargain Car Rentals' awareness campaign. */
const TIKTOK_SMART_PLUS: Record<string, string> = { "7301844291056": "Summer Awareness" };

/** ChatGPT ads spend limits per account: easyaml.com sets none (ticket #7 scenario 2); Leaselab caps its campaign per day. */
const CHATGPT_DAILY_LIMIT: Record<string, boolean> = { oa_leaselab_01: true };

/**
 * Ticket #19 scenario 1: Bargain Car Rentals' three Google campaigns run at $200, $150 and
 * $100 a day, so the suggestions can be worked by hand. Other campaigns' budgets are made up.
 */
export const FIXED_DAILY_BUDGETS: Record<string, readonly number[]> = { "581-204-3367": [200, 150, 100] };

/**
 * Ticket #18's winners scenarios: fixed rates for a few campaigns, ad groups and ads (keyed
 * account:campaign[:ad group[:ad]] by position), on every day, so the KPIs stay steady and the
 * Monday scan (30 Nov to 13 Dec on the seed) finds exactly these. cpa sets conversions to
 * spend ÷ cpa; roas sets conversion value to spend × roas. The rest keep their own rates.
 *
 * - Bargain Car Rentals Google (main KPI CPA): "Search - Airport Locations" has 25 conversions at
 *   a CPA 40% better than the Google Ads average of its 2 non-brand campaigns (scenario 1).
 *   "Search - Brand" is 60% better than that average, but brand never wins (scenario 2).
 * - MUJI Google (main KPI ROAS): the "Homeware - Core terms" ad group is 50% better than the
 *   other ad group in its campaign, but with 3 conversions and $202 spend: an almost winner (scenario 2).
 * - White & Co. Google (main KPI ROAS): "PMax - Fine Jewellery" beats the channel average by
 *   about 42%; Performance Max has no ad groups or ads to compare (scenario 3).
 */
export const WINNER_RATES: Record<string, { cpa?: number; roas?: number }> = {
  "581-204-3367:0": { cpa: 56.96 },
  "581-204-3367:1": { cpa: 85.43 },
  "581-204-3367:2": { cpa: 495.83 },
  "619-330-7452:1:0": { cpa: 67.49, roas: 3 },
  "619-330-7452:1:1": { cpa: 19.7, roas: 2 },
  "347-662-0918:1": { roas: 1.22 },
  "347-662-0918:2": { roas: 2.2 },
};

/** Microsoft shared budgets: Aussie Buckets' two campaigns draw on one daily budget. */
const BING_SHARED_BUDGETS: Record<string, { id: string; daily: number }> = { B013572468: { id: "86420013", daily: 40 } };

/** Split an amount in cents into exact parts with fixed shares. */
function split(key: string, total: number, parts: number): number[] {
  const rand = rng(hash(key));
  const shares = Array.from({ length: parts }, () => 0.6 + rand() * 0.8);
  const sum = shares.reduce((s, w) => s + w, 0);
  let used = 0;
  return shares.map((w, i) => {
    const v = i === parts - 1 ? total - used : Math.round((total * w) / sum);
    used += v;
    return v;
  });
}

type Level = "campaign" | "ad_group" | "ad";

/**
 * An account's structure: top-level campaigns, each with its children (ad groups or ad
 * sets) and their ads. For LinkedIn the top level is the campaign group, and the seed's
 * campaign names are its ad sets.
 */
type Node = { name: string; children: { key: string; name: string }[] };

function tree(connector: string, a: Account): Node[] {
  if (connector === "linkedin") {
    const group = LINKEDIN_CAMPAIGN_GROUPS[a.accountId] ?? "Always on";
    return [{ name: group, children: a.campaigns.map((c) => ({ key: c, name: c })) }];
  }
  if (connector === "facebook") {
    // "Lead Gen - AU Accountants" → "AU Accountants - Broad"; "Retargeting - 30d" → "Retargeting - Broad".
    const short = (name: string) => name.split(" - ")[/^Lead Gen/.test(name) ? 1 : 0];
    return a.campaigns.map((name) => ({ name, children: META_AD_SETS.map((g) => ({ key: g, name: `${short(name)} - ${g}` })) }));
  }
  if (OWN_AD_GROUPS[connector]) return a.campaigns.map((name) => ({ name, children: OWN_AD_GROUPS[connector].map((g) => ({ key: g, name: g })) }));
  return a.campaigns.map((name) => ({ name, children: AD_GROUPS.map((g) => ({ key: g, name: `${name.replace(/^\w+ - /, "")} - ${g}` })) }));
}

const ADS_FOR: Record<string, string[]> = {
  facebook: META_ADS,
  linkedin: LINKEDIN_CREATIVES,
  tiktok: ["In-feed video A", "Spark post B"],
  pinterest: ["Promoted Pin - Lounge", "Promoted Pin - Kitchen"],
  reddit: ["Conversation ad A", "Conversation ad B"],
  openai_ads: ["Answer card A", "Answer card B"],
};
const OWN_AD_GROUPS: Record<string, string[]> = { tiktok: ["Broad 18-44", "Interest - Gifting"], pinterest: ["Interest - Home decor", "Keywords - Living room"], reddit: ["Subreddit targeting", "Interest targeting"], openai_ads: ["Compliance questions", "Comparison questions"] };

/** A row as Windsor's connector names it. Only the fields the request asks for are sent (see pick). */
export type ConnectorRow = Record<string, string | number>;

/** The generic facts behind one fake row, before they're named the connector's way. */
type Facts = {
  date: string;
  a: Account;
  top: Node;
  topId: string;
  topType: string;
  topDailyBudget: number;
  rangeDays: number;
  child?: { id: string; name: string; dailyBudget: number; index: number };
  ad?: { id: string; name: string };
  m: { spend: number; impressions: number; clicks: number; conversions: number; conversion_value: number };
  lostShare: number;
  frequency: number;
};

/** Name the facts the way each Windsor connector does (src/lib/windsor.ts lists the field IDs). */
function named(connector: string, f: Facts): ConnectorRow {
  const { a, m } = f;
  const out: ConnectorRow = { date: f.date, account_id: a.accountId, account_name: a.accountName, spend: m.spend, impressions: m.impressions, clicks: m.clicks };
  if (connector === "facebook") {
    const cbo = /Advantage\+/.test(f.top.name);
    const lifetime = /Summer/.test(f.top.name);
    const scenario = a.accountId === META_CENTS_SCENARIO.accountId && f.top.name === META_CENTS_SCENARIO.campaign && f.child?.name === META_CENTS_SCENARIO.adSet;
    const leads = /Lead/.test(f.top.name);
    Object.assign(out, {
      account_currency: a.currency,
      campaign_id: f.topId,
      campaign: f.top.name,
      campaign_status: "ACTIVE",
      campaign_objective: leads ? "OUTCOME_LEADS" : "OUTCOME_SALES",
      // Meta sends budgets in cents; 0 on the level that has no budget.
      campaign_daily_budget: cbo ? f.topDailyBudget * 100 : 0,
      campaign_lifetime_budget: 0,
      frequency: f.frequency,
      actions_omni_purchase: leads ? 0 : m.conversions,
      actions_lead: leads ? m.conversions : 0,
      action_values_omni_purchase: leads ? 0 : m.conversion_value,
    });
    if (f.child) {
      Object.assign(out, {
        adset_id: f.child.id,
        adset_name: f.child.name,
        adset_status: "ACTIVE",
        adset_daily_budget: cbo || lifetime ? 0 : scenario ? META_CENTS_SCENARIO.cents : f.child.dailyBudget * 100,
        adset_lifetime_budget: lifetime ? f.child.dailyBudget * 31 * 100 : 0,
      });
    }
    if (f.ad) Object.assign(out, { ad_id: f.ad.id, ad_name: f.ad.name });
    return out;
  }
  if (connector === "bing") {
    const shared = BING_SHARED_BUDGETS[a.accountId];
    Object.assign(out, {
      currency_code: a.currency,
      campaign_id: f.topId,
      campaign: f.top.name,
      campaign_status: "Active",
      campaign_type: "Search",
      // Microsoft's budget_amount is the daily cap; campaigns on a shared budget each report the shared amount.
      budget_amount: shared ? shared.daily : f.topDailyBudget,
      budget_id: shared ? shared.id : "",
      conversions_qualified: m.conversions,
      revenue: m.conversion_value,
      impression_lost_to_budget_percent: Math.round(f.lostShare * 10_000) / 100,
    });
    if (f.child) Object.assign(out, { ad_group_id: f.child.id, ad_group_name: f.child.name, ad_group_status: "Active" });
    if (f.ad) Object.assign(out, { ad_id: f.ad.id, ad_title: f.ad.name });
    return out;
  }
  if (connector === "linkedin") {
    Object.assign(out, {
      currency: a.currency,
      campaign_group_id: f.topId,
      campaign_group_name: f.top.name,
      campaign_group_status: "ACTIVE",
      campaign_group_total_budget: f.topDailyBudget * 31,
      conversions: m.conversions,
      average_frequency: f.frequency,
    });
    if (f.child) {
      Object.assign(out, {
        campaign_id: f.child.id,
        campaign: f.child.name,
        campaign_status: "ACTIVE",
        campaign_daily_budget_amount: String(f.child.dailyBudget),
        campaign_total_budget_amount: "",
      });
    }
    if (f.ad) Object.assign(out, { creative_id: f.ad.id, creative_name: f.ad.name });
    return out;
  }
  if (connector === "tiktok") {
    const life = a.accountId === TIKTOK_LIFETIME_SCENARIO.accountId && f.top.name === TIKTOK_LIFETIME_SCENARIO.campaign;
    const smart = TIKTOK_SMART_PLUS[a.accountId] === f.top.name;
    // CBO: the lifetime scenario, Smart+ and "Spark Ads - UGC" set the budget on the campaign; the rest on each ad group.
    const cbo = life || smart || /UGC/.test(f.top.name);
    Object.assign(out, {
      currency: a.currency,
      campaign_id: f.topId,
      campaign: f.top.name,
      campaign_operation_status: "ENABLE",
      objective_type: /Awareness/.test(f.top.name) ? "REACH" : "WEB_CONVERSIONS",
      campaign_automation_type: smart ? "UPGRADED_SMART_PLUS" : "MANUAL",
      campaign_budget: life ? TIKTOK_LIFETIME_SCENARIO.lifetime : cbo ? f.topDailyBudget : 0,
      campaign_budget_mode: life ? "BUDGET_MODE_TOTAL" : cbo ? "BUDGET_MODE_DAY" : "BUDGET_MODE_INFINITE",
      conversions: m.conversions,
      total_complete_payment_rate: m.conversion_value,
      frequency: f.frequency,
    });
    if (f.child) {
      Object.assign(out, {
        ad_group_id: f.child.id,
        ad_group_name: f.child.name,
        adgroup_status: "ENABLE",
        // Under a CBO campaign TikTok reports the ad group as unlimited.
        budget: cbo ? 0 : f.child.dailyBudget,
        ad_group_budget_mode: cbo ? "BUDGET_MODE_INFINITE" : "BUDGET_MODE_DAY",
        schedule_start_time: life ? `${TIKTOK_LIFETIME_SCENARIO.start} 00:00:00` : "2026-11-01 00:00:00",
        schedule_end_time: life ? `${TIKTOK_LIFETIME_SCENARIO.end} 23:59:59` : "",
      });
    }
    if (f.ad) Object.assign(out, { ad_id: f.ad.id, ad_name: f.ad.name });
    return out;
  }
  if (connector === "pinterest") {
    Object.assign(out, {
      currency: a.currency,
      campaign_id: f.topId,
      campaign_name: f.top.name,
      campaign_status: "RUNNING",
      campaign_objective: "CONSIDERATION",
      // Budgets on each ad group, so the campaign has no spend cap.
      campaign_daily_spend_cap: 0,
      campaign_lifetime_spend_cap: 0,
      campaign_start_time: "2026-11-01 00:00:00",
      campaign_end_time: "",
      total_conversions: m.conversions,
      total_conversions_value: m.conversion_value,
      frequency: f.frequency,
    });
    if (f.child) Object.assign(out, { ad_group_id: f.child.id, ad_group_name: f.child.name, ad_group_status: "ACTIVE", ad_group_budget: f.child.dailyBudget, ad_group_budget_type: "DAILY" });
    if (f.ad) Object.assign(out, { pin_promotion_id: f.ad.id, pin_promotion_name: f.ad.name });
    return out;
  }
  if (connector === "reddit") {
    // Campaign budget optimisation: a daily campaign budget, in micros; ad groups carry none.
    Object.assign(out, {
      account_currency: a.currency,
      campaign_id: f.topId,
      campaign_name: f.top.name,
      campaign_configured_status: "ACTIVE",
      campaign_objective: "CONVERSIONS",
      campaign_is_campaign_budget_optimization: true,
      campaign_goal_type: "DAILY_SPEND",
      campaign_goal_value: f.topDailyBudget * 1_000_000,
      conversion_purchase_clicks: m.conversions,
      conversion_purchase_views: 0,
      conversion_lead_clicks: 0,
      conversion_lead_views: 0,
      purchase_total_value: m.conversion_value,
      frequency: f.frequency,
    });
    if (f.child) Object.assign(out, { ad_group_id: f.child.id, ad_group_name: f.child.name, ad_group_configured_status: "ACTIVE", ad_group_budget: 0, ad_group_goal_type: "" });
    if (f.ad) Object.assign(out, { ad_id: f.ad.id, ad_name: f.ad.name });
    return out;
  }
  if (connector === "openai_ads") {
    // No currency field; spend limits are optional and empty when not set.
    const limited = CHATGPT_DAILY_LIMIT[a.accountId];
    Object.assign(out, {
      campaign_id: f.topId,
      campaign: f.top.name,
      campaign_status: "ACTIVE",
      campaign_budget_daily: limited ? f.topDailyBudget : "",
      campaign_budget_lifetime: "",
      campaign_start_time: "2026-11-15T00:00:00Z",
      campaign_end_time: "",
      conversions: m.conversions,
      order_created_attributed_sales: m.conversion_value,
    });
    if (f.child) Object.assign(out, { ad_group_id: f.child.id, ad_group: f.child.name, ad_group_status: "ACTIVE" });
    if (f.ad) Object.assign(out, { ad_id: f.ad.id, ad: f.ad.name });
    return out;
  }
  // Google Ads.
  Object.assign(out, {
    currency: a.currency,
    account_currency_code: a.currency,
    campaign_id: f.topId,
    campaign: f.top.name,
    campaign_type: f.topType,
    campaign_status: "ENABLED",
    budget_amount: f.topDailyBudget * f.rangeDays,
    conversions: m.conversions,
    conversion_value: m.conversion_value,
  });
  if (!f.child) out.search_budget_lost_impression_share = f.topType === "SEARCH" ? f.lostShare : 0;
  if (f.child) Object.assign(out, { ad_group_id: f.child.id, ad_group_name: f.child.name });
  if (f.ad) Object.assign(out, { ad_id: f.ad.id, ad_name: f.ad.name });
  return out;
}

function rowsFor(connector: string, a: Account, from: string, to: string, level: Level = "campaign", shape?: KpiShape, override?: { from: string; to: string; total: number }): ConnectorRow[] {
  const spend = new Map([...earlierSpend(a), ...dailySpend(a), ...(to > SEED_SPEND_TO ? laterSpend(a, override) : [])]);
  const rangeDays = days(from, to).length;
  const nodes = tree(connector, a);
  const topNames = nodes.map((n) => n.name);
  const google = connector === "google_ads";
  const rows: ConnectorRow[] = [];
  // Each campaign, ad group and ad keeps its own rates (cost per click, clicks per impression,
  // conversion rate, order value) from day to day, give or take 3%, so its KPIs are steady and
  // only a scenario moves them past a threshold (ticket #17).
  // Ad groups and ads (ticket #18) keep their campaign's rates, give or take 10% each, so they
  // sit close to their peers like real ones do, and only a seeded scenario stands out by more than 30%.
  type Rates = { cpc: number; perClick: number; cvr: number; aov: number; fixed?: { cpa?: number; roas?: number } };
  const ratesOf = (key: string, parent?: Rates): Rates => {
    const r = rng(hash(key));
    if (!parent) return { cpc: 0.9 + r() * 2.6, perClick: 18 + r() * 40, cvr: 0.02 + r() * 0.06, aov: 40 + r() * 80, fixed: WINNER_RATES[key] };
    const j = () => 0.9 + r() * 0.2;
    const inherited = parent.fixed ? { cpa: parent.fixed.cpa && parent.fixed.cpa * j(), roas: parent.fixed.roas && parent.fixed.roas * j() } : undefined;
    return { cpc: parent.cpc * j(), perClick: parent.perClick * j(), cvr: parent.cvr * j(), aov: parent.aov * j(), fixed: WINNER_RATES[key] ?? inherited };
  };
  const metrics = (cents: number, key: string, date: string, rates: Rates) => {
    const d = rng(hash(`${key}:${date}`));
    const n = () => 0.97 + d() * 0.06;
    const cpc = rates.cpc * n();
    const perClick = rates.perClick * n();
    const cvr = rates.cvr * n();
    const aov = rates.aov * n();
    const clicks = cents === 0 ? 0 : Math.max(1, Math.round(cents / 100 / cpc));
    const ctrFactor = shape && "ctr" in shape && KPI_SCENARIO_DAYS.includes(date) ? shape.ctr : 1;
    const impressions = Math.round((clicks * perClick) / ctrFactor);
    const conversions = Math.round(clicks * cvr * 100) / 100;
    const value = Math.round(conversions * aov * 100) / 100;
    const fixed = rates.fixed;
    if (fixed && (fixed.cpa || fixed.roas)) {
      return {
        spend: cents / 100,
        impressions,
        clicks,
        conversions: fixed.cpa ? Math.round(cents / fixed.cpa) / 100 : conversions,
        conversion_value: fixed.roas ? Math.round(cents * fixed.roas) / 100 : value,
      };
    }
    return { spend: cents / 100, impressions, clicks, conversions, conversion_value: value };
  };
  /** A conversions scenario: that day's conversions shared across the parts by spend, exactly. */
  const reshape = (m: ReturnType<typeof metrics>, date: string, partCents: number, dayCents: number, isLast: boolean, used: { conv: number }) => {
    if (!shape || !("conv" in shape) || !shape.conv.has(date)) return m;
    const total = shape.conv.get(date)!;
    const conv = isLast ? Math.round((total - used.conv) * 100) / 100 : dayCents ? Math.round((total * partCents * 100) / dayCents) / 100 : 0;
    used.conv = Math.round((used.conv + conv) * 100) / 100;
    const aov = m.conversions > 0 ? m.conversion_value / m.conversions : 80;
    return { ...m, conversions: conv, conversion_value: Math.round(conv * aov * 100) / 100 };
  };
  const splitTop = (dayCents: number) => (topNames.length === 1 ? [dayCents] : byCampaign({ ...a, campaigns: topNames }, dayCents));
  for (const date of days(from, to)) {
    const day = spend.get(date);
    if (day === undefined) continue;
    const used = { conv: 0 };
    const parts = splitTop(day);
    parts.forEach((c, i) => {
      const top = nodes[i];
      const name = top.name;
      const topType = google ? campaignType(name) : "";
      // Daily budget: about 110% of the campaign's average day, to the nearest $5.
      const avgDay = (a.spendToDate / 14) * (splitTop(10_000)[i] / 10_000);
      const topDailyBudget = FIXED_DAILY_BUDGETS[a.accountId]?.[i] ?? Math.max(5, Math.round((avgDay * 1.1) / 5) * 5);
      const topId = numericId(`${a.accountId}:${name}`, 11);
      // Frequency and IS lost to budget: steady per campaign too, give or take 3% a day.
      const steady = (what: string, lo: number, span: number, dp: number) =>
        Math.round((lo + rng(hash(`${a.accountId}:${i}:${what}`))() * span) * (0.97 + rng(hash(`${a.accountId}:${date}:${i}:${what}`))() * 0.06) * 10 ** dp) / 10 ** dp;
      const base = { date, a, top, topId, topType, topDailyBudget, rangeDays, frequency: steady("freq", 1.1, 1.2, 2) };
      if (level === "campaign") {
        const m = reshape(metrics(c, `${a.accountId}:${i}`, date, ratesOf(`${a.accountId}:${i}`)), date, c, day, i === parts.length - 1, used);
        rows.push(named(connector, { ...base, m, lostShare: steady("is", 0.02, 0.28, 4) }));
        return;
      }
      // Performance Max has no ad groups or ads in Google's reports.
      if (topType === "PERFORMANCE_MAX") return;
      const children = top.children;
      split(`${a.accountId}:${name}:${date}:groups`, c, children.length).forEach((g, gi) => {
        const childBudget = Math.max(5, Math.round(topDailyBudget / children.length / 5) * 5);
        const child = { id: numericId(`${a.accountId}:${name}:${children[gi].key}`, 12), name: children[gi].name, dailyBudget: childBudget, index: gi };
        const groupRates = ratesOf(`${a.accountId}:${i}:${gi}`, ratesOf(`${a.accountId}:${i}`));
        if (level === "ad_group") {
          rows.push(named(connector, { ...base, child, m: reshape(metrics(g, `${a.accountId}:${i}:${gi}`, date, groupRates), date, g, day, false, { conv: 0 }), lostShare: 0 }));
          return;
        }
        const ads = ADS_FOR[connector] ?? ADS;
        split(`${a.accountId}:${name}:${gi}:${date}:ads`, g, ads.length).forEach((ad, ai) => {
          rows.push(
            named(connector, {
              ...base,
              child,
              ad: { id: numericId(`${a.accountId}:${name}:${gi}:${ai}`, 12), name: ads[ai] },
              m: reshape(metrics(ad, `${a.accountId}:${i}:${gi}:${ai}`, date, ratesOf(`${a.accountId}:${i}:${gi}:${ai}`, groupRates)), date, ad, day, false, { conv: 0 }),
              lostShare: 0,
            }),
          );
        });
      });
    });
  }
  return rows;
}

/** Windsor's own over-quota answer: HTTP 200 with one row of zeros and a plan message (ticket #5 must treat it as no data). */
const OVER_QUOTA_ROW = {
  date: SEED_SPEND_TO,
  account_id: "",
  account_name: "",
  campaign: "",
  currency: "",
  account_currency_code: "",
  spend: 0,
  impressions: 0,
  clicks: 0,
  conversions: 0,
  message: "You have reached the data limit of your plan. Upgrade to continue.",
};

/** Windsor only returns the fields asked for; the level follows from them. */
function pick(rows: ConnectorRow[], fields: string[] | null): unknown[] {
  if (!fields) return rows;
  return rows.map((r) => Object.fromEntries(fields.filter((f) => f in r).map((f) => [f, r[f]])));
}

/** The fields that tell which level a request is for, per connector: Windsor groups rows by the text fields asked for. */
const LEVEL_FIELDS: Record<string, { ad: string; group: string }> = {
  facebook: { ad: "ad_id", group: "adset_id" },
  linkedin: { ad: "creative_id", group: "campaign_id" },
  pinterest: { ad: "pin_promotion_id", group: "ad_group_id" },
};


/**
 * The fake answer to GET connectors.windsor.ai/{connector}?date_from&date_to&fields&select_accounts.
 * Accounts the seed doesn't know get a steady made-up $100 a day, so any account a
 * test asks for still answers.
 */
export function fakeWindsorResponse(
  connector: string,
  q: { dateFrom: string; dateTo: string; accounts: string[] | null; fields?: string[] | null },
  variant: FakeWindsorVariant = "normal",
): { data: unknown[] } {
  if (variant === "empty") return { data: [] };
  if (variant === "over_quota") return { data: [OVER_QUOTA_ROW] };
  const fields = q.fields ?? null;
  const lf = LEVEL_FIELDS[connector] ?? { ad: "ad_id", group: "ad_group_id" };
  const level: Level = fields?.includes(lf.ad) ? "ad" : fields?.includes(lf.group) ? "ad_group" : "campaign";
  const known = ACCOUNTS.filter((a) => a.connector === connector && (!q.accounts || q.accounts.includes(a.accountId)));
  const unknown = (q.accounts ?? [])
    .filter((id) => !ACCOUNTS.some((a) => a.accountId === id))
    .map((id): Account => ({ connector, accountId: id, accountName: id, currency: "AUD", spendToDate: 1400, campaigns: ["Campaign 1", "Campaign 2"] }));
  const missing = variant.startsWith("missing:") ? variant.slice("missing:".length) : null;
  const to = variant === "stale" ? addDays(q.dateTo, -2) : q.dateTo;
  const set = variant.startsWith("spend:") ? variant.slice("spend:".length).split("=") : null;
  const dm = variant.startsWith("days:") ? /^days:(.+)=(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2}):([\d.]+)$/.exec(variant) : null;
  const rows = [...known, ...unknown]
    .map((a) => (set && a.accountId === set[0] ? { ...a, spendToDate: Number(set[1]) } : a))
    .filter((a) => a.accountId !== missing)
    .flatMap((a) => {
      if (to < q.dateFrom) return [];
      const k = variant.startsWith("kpi:") ? kpiShape(variant, a.accountId) : null;
      const acc = k?.fixedDays ? { ...a, fixedDays: { ...(a.fixedDays ?? {}), ...k.fixedDays } } : a;
      return rowsFor(connector, acc, q.dateFrom, to, level, k?.shape, dm && dm[1] === a.accountId ? { from: dm[2], to: dm[3], total: Number(dm[4]) } : undefined);
    });
  return { data: pick(rows, fields) };
}

/** The seeded Windsor account behind a client's channel, if there is one. */
export function seededWindsorAccount(clientId: string, channel: string): string | null {
  const c = SEED.find((s) => s.id === clientId);
  return c?.deals.find((d) => d.channel === channel)?.windsor?.accountId ?? null;
}

/** An account as Windsor's ds-accounts endpoint lists it. */
export type WindsorListedAccount = { datasource: string; account_id: string; account_name: string };

/**
 * Test mode's answer to Windsor's account list (ds-accounts) for one connector: the
 * seeded accounts, plus any "connected later" on System health (ticket #8 scenario 5).
 */
export function fakeWindsorAccountList(connector: string, connected: { connector: string; accountId: string; accountName: string }[] = []): WindsorListedAccount[] {
  const seen = new Set<string>();
  return [...seededWindsorAccounts(), ...connected]
    .filter((a) => a.connector === connector && !seen.has(a.accountId) && seen.add(a.accountId))
    .map((a) => ({ datasource: a.connector, account_id: a.accountId, account_name: a.accountName }));
}
