import { SEED, SEED_SPEND_FROM, SEED_SPEND_TO, UNLINKED_WINDSOR_ACCOUNTS } from "./seed";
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
export type FakeWindsorVariant = "normal" | "empty" | "over_quota" | "stale" | "connection_failed" | "rate_limited" | `missing:${string}`;

type Account = {
  connector: string;
  accountId: string;
  accountName: string;
  currency: string;
  spendToDate: number;
  fixedDays?: Record<string, number>;
  campaigns: readonly string[];
};

const ACCOUNTS: Account[] = [
  ...SEED.flatMap((c) =>
    c.deals.flatMap((d) => (d.channel && d.windsor ? [{ connector: WINDSOR_CONNECTORS[d.channel], ...d.windsor }] : [])),
  ),
  ...UNLINKED_WINDSOR_ACCOUNTS,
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

function days(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = new Date(`${from}T00:00:00Z`); d <= new Date(`${to}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) {
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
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

function rowsFor(a: Account, from: string, to: string, level: Level = "campaign"): WindsorRow[] {
  const spend = dailySpend(a);
  const rangeDays = days(from, to).length;
  const rows: WindsorRow[] = [];
  for (const date of days(from, to)) {
    const day = spend.get(date);
    if (day === undefined) continue;
    byCampaign(a, day).forEach((c, i) => {
      const name = a.campaigns[i];
      const type = campaignType(name);
      // Daily budget: about 110% of the campaign's average day, to the nearest $5.
      const avgDay = (a.spendToDate / 14) * (byCampaign(a, 10_000)[i] / 10_000);
      const dailyBudget = Math.max(5, Math.round((avgDay * 1.1) / 5) * 5);
      const campaign = {
        date,
        account_id: a.accountId,
        account_name: a.accountName,
        currency: a.currency,
        account_currency_code: a.currency,
        campaign_id: numericId(`${a.accountId}:${name}`, 11),
        campaign: name,
        campaign_type: type,
        campaign_status: "ENABLED",
        budget_amount: dailyBudget * rangeDays,
      };
      const metrics = (cents: number, key: string) => {
        const r = rng(hash(key));
        const cpc = 0.9 + r() * 2.6;
        const clicks = cents === 0 ? 0 : Math.max(1, Math.round(cents / 100 / cpc));
        const impressions = clicks * Math.round(18 + r() * 40);
        const conversions = Math.round(clicks * (0.02 + r() * 0.06) * 100) / 100;
        return {
          spend: cents / 100,
          impressions,
          clicks,
          conversions,
          conversion_value: Math.round(conversions * (40 + r() * 80) * 100) / 100,
        };
      };
      if (level === "campaign") {
        const r = rng(hash(`${a.accountId}:${date}:${i}:is`));
        rows.push({
          ...campaign,
          ...metrics(c, `${a.accountId}:${date}:${i}`),
          search_budget_lost_impression_share: type === "SEARCH" ? Math.round(r() * 0.3 * 10_000) / 10_000 : 0,
        });
        return;
      }
      // Performance Max has no ad groups or ads in Google's reports.
      if (type === "PERFORMANCE_MAX") return;
      split(`${a.accountId}:${name}:${date}:groups`, c, AD_GROUPS.length).forEach((g, gi) => {
        const group = { ad_group_id: numericId(`${a.accountId}:${name}:${AD_GROUPS[gi]}`, 12), ad_group_name: `${name.replace(/^\w+ - /, "")} - ${AD_GROUPS[gi]}` };
        if (level === "ad_group") {
          rows.push({ ...campaign, ...group, ...metrics(g, `${a.accountId}:${date}:${i}:${gi}`) });
          return;
        }
        split(`${a.accountId}:${name}:${gi}:${date}:ads`, g, ADS.length).forEach((ad, ai) => {
          rows.push({
            ...campaign,
            ...group,
            ad_id: numericId(`${a.accountId}:${name}:${gi}:${ai}`, 12),
            ad_name: ADS[ai],
            ...metrics(ad, `${a.accountId}:${date}:${i}:${gi}:${ai}`),
          });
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
function pick(rows: WindsorRow[], fields: string[] | null): unknown[] {
  if (!fields) return rows;
  return rows.map((r) => Object.fromEntries(fields.filter((f) => f in r).map((f) => [f, r[f as keyof WindsorRow]])));
}

const addDays = (d: string, n: number) => {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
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
  const level: Level = fields?.includes("ad_id") ? "ad" : fields?.includes("ad_group_id") ? "ad_group" : "campaign";
  const known = ACCOUNTS.filter((a) => a.connector === connector && (!q.accounts || q.accounts.includes(a.accountId)));
  const unknown = (q.accounts ?? [])
    .filter((id) => !ACCOUNTS.some((a) => a.accountId === id))
    .map((id): Account => ({ connector, accountId: id, accountName: id, currency: "AUD", spendToDate: 1400, campaigns: ["Campaign 1", "Campaign 2"] }));
  const missing = variant.startsWith("missing:") ? variant.slice("missing:".length) : null;
  const to = variant === "stale" ? addDays(q.dateTo, -2) : q.dateTo;
  const rows = [...known, ...unknown].filter((a) => a.accountId !== missing).flatMap((a) => (to < q.dateFrom ? [] : rowsFor(a, q.dateFrom, to, level)));
  return { data: pick(rows, fields) };
}

/** The seeded Windsor account behind a client's channel, if there is one. */
export function seededWindsorAccount(clientId: string, channel: string): string | null {
  const c = SEED.find((s) => s.id === clientId);
  return c?.deals.find((d) => d.channel === channel)?.windsor?.accountId ?? null;
}
