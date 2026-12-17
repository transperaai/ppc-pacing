import type { Channel, SizeBand } from "@/lib/clients";
import { WINDSOR_CONNECTORS as CONNECTOR } from "@/lib/windsor";

// The test-mode seed (F-29, maintenance kit A8). It is the seed reference table in
// docs/planning/tickets.md, written as data: the 6 pilot clients with their real
// HubSpot channel deals and AMs, plus a seeded Pinterest and Reddit client.
// Budgets are seeded figures (HubSpot's Amount is the retainer, not the budget).
//
// Everything here is fixed: ids, HubSpot ids, Windsor account ids and spend to date.
// Loading or resetting the seed always gives exactly the same rows, so every later
// ticket's done scenarios give the same numbers. The fake HubSpot and Windsor
// responses (src/lib/test-mode/fake-*.ts) are generated from this file too.

/** "Today" in every scenario. The morning load has spend to the day before. */
export const SEED_TODAY = "2026-12-15";
export const SEED_SPEND_FROM = "2026-12-01";
export const SEED_SPEND_TO = "2026-12-14";
/**
 * Ticket #17: Windsor also has figures for the weeks before December (each day near the
 * account's 1–14 Dec average), so KPIs have their previous 4-week average from the start.
 */
export const SEED_HISTORY_FROM = "2026-10-25";

export type PpcStatus = "active" | "paused" | "ended";

export type SeedDeal = {
  id: string;
  hubspotDealId: string;
  dealName: string;
  /** null: HubSpot's Performance Channel is empty or "Other", so the deal needs setup and isn't paced. */
  channel: Channel | null;
  /** HubSpot's Performance Channel as typed there. */
  performanceChannel: string;
  /** Client Channel Budget per month; null when HubSpot has none. */
  monthlyBudget: number | null;
  ppcStatus: PpcStatus;
  /** The ad account Windsor has for this deal (not linked yet: linking is a later ticket). */
  windsor: {
    accountId: string;
    accountName: string;
    currency: string;
    /** Total spend 1–14 Dec, exact to the cent. */
    spendToDate: number;
    /** Fixed spend on particular days, where a later scenario depends on it. */
    fixedDays?: Record<string, number>;
    campaigns: string[];
  } | null;
};

export type SeedClient = {
  id: string;
  hubspotCompanyId: string;
  name: string;
  domain: string;
  sizeBand: SizeBand;
  accountManager: string;
  /** HubSpot's Client Total Budget per month. */
  totalBudget: number;
  currency: string;
  ppcStatus: PpcStatus;
  deals: SeedDeal[];
};

const clientId = (n: number) => `5eed0000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const dealId = (c: number, d: number) => `5eed0000-0000-4000-8001-${String(c * 100 + d).padStart(12, "0")}`;

const LABEL: Record<Channel, string> = {
  google_ads: "Google Ads",
  meta: "Meta",
  microsoft: "Microsoft",
  linkedin: "LinkedIn",
  tiktok: "TikTok",
  pinterest: "Pinterest",
  reddit: "Reddit",
  chatgpt: "ChatGPT",
};

type DealIn = {
  channel: Channel;
  budget: number;
  spend: number;
  account: string;
  campaigns: string[];
  fixedDays?: Record<string, number>;
  /** Windsor's name for the account, when it isn't "<client> <channel>". */
  accountName?: string;
};

function client(
  n: number,
  c: Omit<SeedClient, "id" | "hubspotCompanyId" | "deals" | "currency" | "ppcStatus" | "totalBudget">,
  deals: DealIn[],
  extra: SeedDeal[] = [],
): SeedClient {
  return {
    id: clientId(n),
    hubspotCompanyId: String(31_800_000_100 + n),
    currency: "AUD",
    ppcStatus: "active",
    totalBudget: deals.reduce((s, d) => s + d.budget, 0),
    ...c,
    deals: [
      ...deals.map(
        (d, i): SeedDeal => ({
          id: dealId(n, i + 1),
          hubspotDealId: String(41_900_000_000 + n * 100 + i + 1),
          dealName: `${c.name} - ${LABEL[d.channel]}`,
          channel: d.channel,
          performanceChannel: LABEL[d.channel],
          monthlyBudget: d.budget,
          ppcStatus: "active",
          windsor: {
            accountId: d.account,
            accountName: d.accountName ?? `${c.name} ${LABEL[d.channel]}`,
            currency: "AUD",
            spendToDate: d.spend,
            fixedDays: d.fixedDays,
            campaigns: d.campaigns,
          },
        }),
      ),
      ...extra,
    ],
  };
}

export const SEED: readonly SeedClient[] = [
  client(1, { name: "Aussie Buckets", domain: "aussiebuckets.com.au", sizeBand: "medium", accountManager: "Shrishti" }, [
    // Windsor names it "Aussie Buckets AU" (ticket #8 scenario 1 links it again after an unlink).
    { channel: "google_ads", budget: 6000, spend: 2650, account: "412-873-1190", accountName: "Aussie Buckets AU", campaigns: ["Search - Brand", "Search - Buckets Generic", "PMax - Shopping"] },
    { channel: "meta", budget: 3000, spend: 1288.4, account: "act_1029384756", campaigns: ["Prospecting - Advantage+", "Retargeting - 30d"] },
    { channel: "microsoft", budget: 1000, spend: 395.2, account: "B013572468", campaigns: ["Search - Brand", "Search - Generic"] },
  ]),
  client(2, { name: "Bargain Car Rentals", domain: "bargaincarrentals.com.au", sizeBand: "large", accountManager: "Wendlley" }, [
    // $300 yesterday: ticket #8's "two accounts on one channel" scenario adds Bargain Car Rentals NZ's $200.
    { channel: "google_ads", budget: 15000, spend: 6000, account: "581-204-3367", campaigns: ["Search - Brand", "Search - Airport Locations", "Search - One Way Hire"], fixedDays: { "2026-12-14": 300 } },
    { channel: "meta", budget: 6000, spend: 3105.6, account: "act_2048193657", campaigns: ["Summer Road Trips - Prospecting", "Retargeting - Quote Abandon"] },
    { channel: "tiktok", budget: 3000, spend: 1342.1, account: "7301844291056", campaigns: ["Summer Awareness", "Spark Ads - UGC"] },
  ]),
  client(3, { name: "easyaml.com", domain: "easyaml.com", sizeBand: "small", accountManager: "Shrishti" }, [
    { channel: "google_ads", budget: 2000, spend: 921.75, account: "730-918-2245", campaigns: ["Search - AML Compliance", "Search - Brand"] },
    { channel: "linkedin", budget: 1200, spend: 402.3, account: "508812374", campaigns: ["Compliance Officers - Lead Gen", "Retargeting - Site Visitors"] },
    { channel: "meta", budget: 800, spend: 355.1, account: "act_3076451928", campaigns: ["Lead Gen - AU Accountants"] },
    { channel: "chatgpt", budget: 500, spend: 118.4, account: "oa_easyaml_01", campaigns: ["AML Questions - Test"] },
    { channel: "microsoft", budget: 300, spend: 140.9, account: "B024681357", campaigns: ["Search - AML Compliance"] },
  ]),
  client(
    4,
    { name: "Leaselab", domain: "leaselab.com.au", sizeBand: "medium", accountManager: "Wendlley" },
    [
      { channel: "google_ads", budget: 8000, spend: 3540.25, account: "264-551-9083", campaigns: ["Search - Novated Lease", "Search - Brand", "PMax - EV Leasing"] },
      { channel: "meta", budget: 4000, spend: 1795.8, account: "act_4019283746", campaigns: ["EV Lease Calculator - Prospecting", "Retargeting - 14d"] },
      { channel: "microsoft", budget: 1500, spend: 702.15, account: "B035791246", campaigns: ["Search - Novated Lease"] },
      { channel: "chatgpt", budget: 500, spend: 210.6, account: "oa_leaselab_01", campaigns: ["Novated Lease Questions"] },
    ],
    [
      // Edge case (ticket #4): the old combined deal, Performance Channel "Other", no budget. Needs setup, never paced.
      {
        id: dealId(4, 9),
        hubspotDealId: "41900000409",
        dealName: "Leaselab - Bing Ads & ChatGPT Ads",
        channel: null,
        performanceChannel: "Other",
        monthlyBudget: null,
        ppcStatus: "active",
        windsor: null,
      },
    ],
  ),
  client(5, { name: "MUJI", domain: "muji.com.au", sizeBand: "medium", accountManager: "Wendlley" }, [
    { channel: "meta", budget: 5000, spend: 2602.4, account: "act_5038271946", campaigns: ["Christmas Gifting - Advantage+", "Catalogue - Dynamic"] },
    // $80 yesterday: ticket #9's "Paused but still spending" scenario.
    { channel: "tiktok", budget: 2500, spend: 1105.7, account: "7301855302167", campaigns: ["Christmas Gifting", "Spark Ads - Stationery"], fixedDays: { "2026-12-14": 80 } },
    { channel: "google_ads", budget: 2500, spend: 1131.2, account: "619-330-7452", campaigns: ["Search - Brand", "Shopping - Homeware"] },
  ]),
  client(6, { name: "White & Co.", domain: "whiteandco.com.au", sizeBand: "medium", accountManager: "Sophie" }, [
    { channel: "google_ads", budget: 9000, spend: 4012.85, account: "347-662-0918", campaigns: ["Search - Brand", "Search - Bridal", "PMax - Fine Jewellery"] },
    // $0 yesterday after spending the 3 days before: ticket #9's "stopped spending" scenario.
    { channel: "meta", budget: 6000, spend: 2390, account: "act_6047382910", campaigns: ["Engagement Rings - Prospecting", "Retargeting - Catalogue"], fixedDays: { "2026-12-14": 0 } },
  ]),
  client(7, { name: "Seeded Pinterest Co.", domain: "seeded-pinterest.example", sizeBand: "small", accountManager: "Sophie" }, [
    { channel: "pinterest", budget: 2000, spend: 880.45, account: "549755813901", campaigns: ["Home Inspiration - Consideration"] },
  ]),
  client(8, { name: "Seeded Reddit Co.", domain: "seeded-reddit.example", sizeBand: "small", accountManager: "Sophie" }, [
    { channel: "reddit", budget: 1500, spend: 690.3, account: "t2_seededreddit", campaigns: ["r/AusFinance - Conversation Ads"] },
  ]),
];

/**
 * Windsor accounts no seeded deal is linked to. They are in Windsor's account list from
 * the start, so they show in Needs linking (ticket #8):
 * - easyaml.com US: its US Google account, reporting in USD for an AUD client (ticket #5's
 *   currency scenario links it on System health). Keep it first.
 * - Bargain Car Rentals NZ: a second Google account for Bargain Car Rentals, $200
 *   yesterday. Confirming it gives two accounts on one deal (ticket #8 scenario 4).
 * - Harbour Physio: a Meta account no deal claims (ticket #8 scenario 2: Unmapped).
 */
export const UNLINKED_WINDSOR_ACCOUNTS = [
  { connector: "google_ads", accountId: "905-114-6620", accountName: "easyaml.com US", currency: "USD", spendToDate: 412.6, campaigns: ["Search - AML US"] },
  {
    connector: "google_ads",
    accountId: "581-990-4410",
    accountName: "Bargain Car Rentals NZ",
    currency: "AUD",
    spendToDate: 1850,
    fixedDays: { "2026-12-14": 200 },
    campaigns: ["Search - NZ One Way Hire"],
  },
  { connector: "facebook", accountId: "act_7712093345", accountName: "Harbour Physio", currency: "AUD", spendToDate: 412.9, campaigns: ["Bookings - Prospecting"] },
] as const;

/**
 * Accounts that aren't in Windsor's list until someone connects them there. On System
 * health, "Connect an account in Windsor" adds one, as if an AM connected it at 11:00;
 * "Check Windsor now" then finds it straight away (ticket #8 scenario 5).
 */
export const LATER_WINDSOR_ACCOUNTS = [
  { connector: "google_ads", accountId: "619-552-8834", accountName: "MUJI Online Store", currency: "AUD", spendToDate: 640.5, campaigns: ["Shopping - Online Store"] },
] as const;

/** Every account the fake Windsor knows: the seeded deals' own, then the unlinked ones (always listed). */
export function seededWindsorAccounts(): { connector: string; accountId: string; accountName: string }[] {
  return [
    ...SEED.flatMap((c) => c.deals.flatMap((d) => (d.channel && d.windsor ? [{ connector: CONNECTOR[d.channel], accountId: d.windsor.accountId, accountName: d.windsor.accountName }] : []))),
    ...UNLINKED_WINDSOR_ACCOUNTS.map((a) => ({ connector: a.connector, accountId: a.accountId, accountName: a.accountName })),
  ];
}

/** The rows that loading the seed writes, in the shape the database stores. */
export function seedRows(without: string[] = []) {
  const seed = SEED.filter((c) => !without.includes(c.id));
  const clients = seed.map((c) => ({
    id: c.id,
    name: c.name,
    size_band: c.sizeBand,
    channels: c.deals.flatMap((d) => (d.channel ? [d.channel] : [])),
    account_manager: c.accountManager,
    total_budget: c.totalBudget,
    currency: c.currency,
    hubspot_company_id: c.hubspotCompanyId,
    ppc_status: c.ppcStatus,
  }));
  const deals = seed.flatMap((c) =>
    c.deals.map((d) => ({
      id: d.id,
      client_id: c.id,
      hubspot_deal_id: d.hubspotDealId,
      deal_name: d.dealName,
      channel: d.channel,
      monthly_budget: d.monthlyBudget,
      ppc_status: d.ppcStatus,
      account_manager: c.accountManager,
      performance_channel: d.performanceChannel,
    })),
  );
  return { clients, deals };
}

/**
 * The seeded links (ticket #5): every seeded channel deal's Windsor account is linked,
 * as if an AM had confirmed it, so the load has something to read. easyaml.com's US
 * account stays unlinked until the currency scenario links it on System health.
 */
export function seedLinks() {
  return SEED.flatMap((c) =>
    c.deals.flatMap((d) => (d.channel && d.windsor ? [{ dealId: d.id, channel: d.channel, accountId: d.windsor.accountId, accountName: d.windsor.accountName }] : [])),
  );
}
