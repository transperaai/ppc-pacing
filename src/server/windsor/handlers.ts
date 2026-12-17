import { z } from "zod";
import { env } from "@/lib/env";
import { UNLINKED_WINDSOR_ACCOUNTS, SEED } from "@/lib/test-mode/seed";
import type { Deps } from "../deps";
import { guarded, jsonResponse } from "../guard";
import { runDailyLoad } from "./daily-load";

// Starting the Windsor daily load: by Vercel Cron at 6:00, or by an Admin on System
// health. In test mode the Admin can choose which saved Windsor answer comes back, to
// see each data check stop the load (AC-03). An "only:<connector>:" answer breaks one
// channel and gives the others normal figures (ticket #6).

export const TEST_RESPONSES = {
  normal: "Normal figures",
  "missing:581-204-3367": "Nothing for Bargain Car Rentals' Google account",
  "only:facebook:missing:act_3076451928": "Nothing for easyaml.com's Meta account (other channels normal)",
  "only:facebook:connection_failed": "Meta can't be reached (other channels normal)",
  empty: "Empty response",
  over_quota: "Over quota (row of zeros)",
  stale: "Out-of-date data",
  connection_failed: "Connection failed",
} as const;

const body = z.object({ response: z.enum(Object.keys(TEST_RESPONSES) as [keyof typeof TEST_RESPONSES]).optional() }).strict();

export const runLoadNow = guarded("jobs.runTest", async (req, { user, deps }) => {
  const parsed = body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return jsonResponse({ error: "Choose one of the listed Windsor responses." }, 400);
  const testMode = await deps.testMode();
  if (!testMode && parsed.data.response && parsed.data.response !== "normal") {
    return jsonResponse({ error: "Choosing Windsor's answer only works in test mode." }, 409);
  }
  const { run, results } = await runDailyLoad(deps, { userId: user.id, fakeVariant: testMode ? parsed.data.response : undefined });
  return jsonResponse({ run, results }, 201);
});

/** Vercel Cron: GET with "Authorization: Bearer $CRON_SECRET". Anyone else gets 401. */
export async function cronDailyLoad(req: Request, deps: Deps): Promise<Response> {
  const secret = env.cronSecret();
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return jsonResponse({ error: "Not allowed." }, 401);
  const { run } = await runDailyLoad(deps, { userId: null });
  return jsonResponse({ run }, 200);
}

/** Test mode scenario: link easyaml.com's US Google account (USD) to its AUD client, to see "Needs setup: currency". */
export const linkUsdAccount = guarded("jobs.runTest", async (_req, { user, deps }) => {
  if (!(await deps.testMode())) return jsonResponse({ error: "Switch test mode on first." }, 409);
  const easyaml = SEED.find((c) => c.name === "easyaml.com")!;
  const deal = easyaml.deals.find((d) => d.channel === "google_ads")!;
  const usd = UNLINKED_WINDSOR_ACCOUNTS[0];
  const link = await deps.linkedAccounts.link({ dealId: deal.id, connector: usd.connector, accountId: usd.accountId, accountName: usd.accountName, linkedBy: user.id });
  return jsonResponse(link, 201);
});

/** Ticket #9's pacing scenarios: Aussie Buckets' Google spend to 14 Dec, read again for the whole month. */
export const PACING_SCENARIOS = {
  "2650": "$2,650 (seeded figures)",
  "2700": "$2,700 (before a mid-month change)",
  "2900": "$2,900 (+7.0%)",
  "3200": "$3,200 (+18.1%)",
} as const;

const scenarioBody = z.object({ spend: z.enum(Object.keys(PACING_SCENARIOS) as [keyof typeof PACING_SCENARIOS]) }).strict();

/** Test mode only: run the morning load with Aussie Buckets' Google account (412-873-1190) spending a set total to 14 Dec. */
export const runPacingScenario = guarded("jobs.runTest", async (req, { user, deps }) => {
  if (!(await deps.testMode())) return jsonResponse({ error: "Switch test mode on first." }, 409);
  const parsed = scenarioBody.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return jsonResponse({ error: "Choose one of the listed figures." }, 400);
  const account = SEED.find((c) => c.name === "Aussie Buckets")!.deals.find((d) => d.channel === "google_ads")!.windsor!.accountId;
  const { run, results } = await runDailyLoad(deps, { userId: user.id, fakeVariant: `only:google_ads:spend:${account}=${parsed.data.spend}`, wholeMonth: true });
  return jsonResponse({ run, results }, 201);
});

/**
 * Ticket #17's KPI scenarios. Each runs the morning load again, reading the earlier weeks
 * too, with one account's last 8 days reshaped (see fake-windsor's "kpi:" answers), so the
 * 7-day windows to 13 and to 14 Dec are both past (or not past) the threshold.
 */
export const KPI_SCENARIOS = {
  normal: "Normal figures (6 weeks)",
  leaselab_cpa_100: "Leaselab Google: CPA $100, 15 conversions",
  leaselab_cpa_100_low: "Leaselab Google: CPA $100, 6 conversions",
  muji_ctr_drop: "MUJI Meta: CTR 25% below its 4-week average",
} as const;

const kpiScenarioBody = z.object({ scenario: z.enum(Object.keys(KPI_SCENARIOS) as [keyof typeof KPI_SCENARIOS]) }).strict();

export const runKpiScenario = guarded("jobs.runTest", async (req, { user, deps }) => {
  if (!(await deps.testMode())) return jsonResponse({ error: "Switch test mode on first." }, 409);
  const parsed = kpiScenarioBody.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return jsonResponse({ error: "Choose one of the listed scenarios." }, 400);
  const acct = (client: string, channel: string) => SEED.find((c) => c.name === client)!.deals.find((d) => d.channel === channel)!.windsor!.accountId;
  const variant = {
    normal: "normal",
    leaselab_cpa_100: `only:google_ads:kpi:${acct("Leaselab", "google_ads")}:conv=15,cpa=100`,
    leaselab_cpa_100_low: `only:google_ads:kpi:${acct("Leaselab", "google_ads")}:conv=6,cpa=100`,
    muji_ctr_drop: `only:facebook:kpi:${acct("MUJI", "meta")}:ctr=0.75`,
  }[parsed.data.scenario];
  const { run, results, alerts } = await runDailyLoad(deps, { userId: user.id, fakeVariant: variant, wholeMonth: true });
  return jsonResponse({ run, results: results.length, alerts: alerts ? { opened: alerts.opened.map((a) => a.ref), closed: alerts.closed.map((a) => a.ref) } : null }, 201);
});
