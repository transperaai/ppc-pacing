import { z } from "zod";
import { CHANNEL_LABELS } from "@/lib/clients";
import { fakeDaySpend } from "@/lib/test-mode/fake-windsor";
import { SEED, SEED_TODAY } from "@/lib/test-mode/seed";
import { addDays, daysBetween } from "@/lib/windsor-load";
import type { Deps } from "../deps";
import { guarded, jsonResponse } from "../guard";
import { setTestDealBudget } from "../hubspot/handlers";
import { loadToday, runDailyLoad } from "../windsor/daily-load";

// Ticket #16's test-mode time travel (System health). Test mode's "today" is the seed's
// 15 Dec; these move it on and run the morning load, so an Extra can be seen ending
// (scenario 2) and the 1st of a month rolling over (scenario 4). Resetting the seed brings
// today back to 15 Dec.

export const TIME_TRAVEL = {
  // Ticket #12: a Saturday (no summary, immediate alerts still post) and the Monday after (weekend recap).
  "2026-12-19": "Go to Sat 19 Dec",
  "2026-12-20": "Go to 20 Dec",
  "2026-12-21": "Go to Mon 21 Dec",
  "2026-12-31": "Go to 31 Dec",
  "2027-01-01": "Go to 1 Jan (month rollover)",
} as const;

/** Scenario 4's month-end changes, as if made in HubSpot on 1 Jan: the $4,000 change scheduled for White & Co. Meta applies, and Seeded Reddit Co.'s January budget is blank. */
export const MONTH_END = {
  scheduled: { client: "White & Co.", channel: "meta" as const, budget: 4000 },
  blank: { client: "Seeded Reddit Co.", channel: "reddit" as const },
};

const seedDeal = (client: string, channel: string) => SEED.find((c) => c.name === client)!.deals.find((d) => d.channel === channel)!;

const travelBody = z.object({ to: z.enum(Object.keys(TIME_TRAVEL) as [keyof typeof TIME_TRAVEL]) }).strict();

export const timeTravel = guarded("jobs.runTest", async (req, { user, deps }) => {
  if (!(await deps.testMode())) return jsonResponse({ error: "Switch test mode on first." }, 409);
  const parsed = travelBody.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return jsonResponse({ error: "Choose one of the listed days." }, 400);
  const to = parsed.data.to;
  const from = await loadToday(deps);
  if (to <= from) return jsonResponse({ error: "Test mode is already on or past that day. Reset the seed to go back to 15 Dec." }, 409);
  await deps.testClock.set(to);
  if (to === "2027-01-01") {
    const s = seedDeal(MONTH_END.scheduled.client, MONTH_END.scheduled.channel);
    const b = seedDeal(MONTH_END.blank.client, MONTH_END.blank.channel);
    for (const [deal, budget] of [[s.hubspotDealId, MONTH_END.scheduled.budget], [b.hubspotDealId, null]] as const) {
      const problem = await setTestDealBudget(deps, deal, budget, user.id);
      if (problem && problem !== "Nothing changed.") return jsonResponse({ error: problem }, 409);
    }
  }
  // Load only the skipped days (from the old today), so figures loaded earlier (scenario 2's) stay as they were.
  const { run } = await runDailyLoad(deps, { userId: user.id, from });
  return jsonResponse({ today: to, run }, 201);
});

/**
 * Scenario 2: White & Co. Meta's Extra ends $300 underspent. Moves today to the day after the
 * Extra ends and loads the days between with just enough spend for that. With campaigns linked
 * (Austin, 17 Dec) the Extra's spend is its campaigns' spend, which the fake figures share out
 * by fixed weights, so the account's total for those days is tuned until the linked campaigns
 * land exactly $300 under.
 */
export const extraUnderspend = guarded("jobs.runTest", async (_req, { user, deps }) => {
  if (!(await deps.testMode())) return jsonResponse({ error: "Switch test mode on first." }, 409);
  const today = await loadToday(deps);
  if (today !== SEED_TODAY) return jsonResponse({ error: "Reset the seed first, so today is 15 Dec." }, 409);
  const seed = seedDeal("White & Co.", "meta");
  const deal = (await deps.deals.list()).find((d) => d.id === seed.id);
  const x = (await deps.extras.list(today)).find((e) => e.dealId === seed.id && !e.endedAt);
  if (!deal || !x) return jsonResponse({ error: `Add an Extra on White & Co. ${CHANNEL_LABELS.meta} in the Flight planner first (ending on or after ${today}).` }, 409);
  if (x.start > addDays(today, -1)) return jsonResponse({ error: "Use an Extra that started before today, as scenario 2's 10 to 19 Dec does." }, 409);
  const target = x.amount - 300;
  const account = seed.windsor!.accountId;
  const load = (rest: number) =>
    runDailyLoad(deps, { userId: user.id, wholeMonth: true, fakeVariant: `only:facebook:days:${account}=${today}..${x.end}:${Math.round(rest * 100) / 100}` });

  if (!x.campaigns.length) {
    // An Extra saved before campaigns were linked: its spend is the spend above the normal budget's plan.
    const normalPerDay = (deal.monthlyBudget ?? 0) / daysBetween(`${today.slice(0, 8)}01`, lastDay(today));
    const want = target + normalPerDay * daysBetween(x.start, x.end);
    let known = 0;
    for (let d = x.start; d < today; d = addDays(d, 1)) known += fakeDaySpend(account, d);
    const rest = Math.round((want - known) * 100) / 100;
    if (rest < 0) return jsonResponse({ error: "This Extra has already spent too much to end $300 under." }, 409);
    await deps.testClock.set(addDays(x.end, 1));
    const { run } = await load(rest);
    return jsonResponse({ today: addDays(x.end, 1), run }, 201);
  }

  const ids = new Set(x.campaigns.map((c) => c.id));
  const linked = async (from: string, to: string) =>
    (await deps.metrics.campaignSpend(from)).filter((r) => r.dealId === deal.id && ids.has(r.campaignId) && r.date >= from && r.date <= to).reduce((s, r) => s + r.spend, 0);
  const total = async (from: string, to: string) =>
    (await deps.metrics.campaignSpend(from)).filter((r) => r.dealId === deal.id && r.date >= from && r.date <= to).reduce((s, r) => s + r.spend, 0);
  const before = addDays(today, -1);
  const known = await linked(x.start, before);
  const share = (await total(x.start, before)) > 0 ? known / (await total(x.start, before)) : 0;
  if (share <= 0) return jsonResponse({ error: "The Extra's campaigns have no spend yet, so the scenario can't be set up." }, 409);
  if (known > target) return jsonResponse({ error: "This Extra has already spent too much to end $300 under." }, 409);
  await deps.testClock.set(addDays(x.end, 1));
  let rest = (target - known) / share;
  let run: Awaited<ReturnType<typeof load>>["run"] | null = null;
  // The shares round to the cent each day, so a few passes may be needed to land on the cent.
  for (let pass = 0; pass < 8; pass++) {
    ({ run } = await load(rest));
    const gap = Math.round((target - (await linked(x.start, x.end))) * 100) / 100;
    if (gap === 0) break;
    rest += Math.abs(gap) >= 0.05 ? gap / share : Math.sign(gap) * 0.01;
  }
  return jsonResponse({ today: addDays(x.end, 1), run }, 201);
});

function lastDay(day: string) {
  const [y, m] = day.split("-").map(Number);
  return `${day.slice(0, 8)}${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
}
