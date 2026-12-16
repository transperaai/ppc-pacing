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
  campaign: string;
  currency: string;
  spend: number;
  impressions: number;
  clicks: number;
  conversions: number;
};

export type FakeWindsorVariant = "normal" | "empty" | "over_quota";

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

function rowsFor(a: Account, from: string, to: string): WindsorRow[] {
  const spend = dailySpend(a);
  const rows: WindsorRow[] = [];
  for (const date of days(from, to)) {
    const day = spend.get(date);
    if (day === undefined) continue;
    byCampaign(a, day).forEach((c, i) => {
      const r = rng(hash(`${a.accountId}:${date}:${i}`));
      const cpc = 0.9 + r() * 2.6;
      const clicks = c === 0 ? 0 : Math.max(1, Math.round(c / 100 / cpc));
      rows.push({
        date,
        account_id: a.accountId,
        account_name: a.accountName,
        campaign: a.campaigns[i],
        currency: a.currency,
        spend: c / 100,
        impressions: clicks * Math.round(18 + r() * 40),
        clicks,
        conversions: Math.round(clicks * (0.02 + r() * 0.06) * 100) / 100,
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
  spend: 0,
  impressions: 0,
  clicks: 0,
  conversions: 0,
  message: "You have reached the data limit of your plan. Upgrade to continue.",
};

/**
 * The fake answer to GET connectors.windsor.ai/{connector}?date_from&date_to&select_accounts.
 * Accounts the seed doesn't know get a steady made-up $100 a day, so any account a
 * test asks for still answers.
 */
export function fakeWindsorResponse(
  connector: string,
  q: { dateFrom: string; dateTo: string; accounts: string[] | null },
  variant: FakeWindsorVariant = "normal",
): { data: unknown[] } {
  if (variant === "empty") return { data: [] };
  if (variant === "over_quota") return { data: [OVER_QUOTA_ROW] };
  const known = ACCOUNTS.filter((a) => a.connector === connector && (!q.accounts || q.accounts.includes(a.accountId)));
  const unknown = (q.accounts ?? [])
    .filter((id) => !ACCOUNTS.some((a) => a.accountId === id))
    .map((id): Account => ({ connector, accountId: id, accountName: id, currency: "AUD", spendToDate: 1400, campaigns: ["Campaign 1", "Campaign 2"] }));
  return { data: [...known, ...unknown].flatMap((a) => rowsFor(a, q.dateFrom, q.dateTo)) };
}

/** The seeded Windsor account behind a client's channel, if there is one. */
export function seededWindsorAccount(clientId: string, channel: string): string | null {
  const c = SEED.find((s) => s.id === clientId);
  return c?.deals.find((d) => d.channel === channel)?.windsor?.accountId ?? null;
}
