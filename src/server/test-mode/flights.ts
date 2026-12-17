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
  "2026-12-20": "Go to 20 Dec",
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
 * Scenario 2: White & Co. Meta's Extra ends $300 underspent (combined). Moves today to the day
 * after the Extra ends and loads the days between with just enough spend for that.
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
  // Combined: spend over the Extra's dates above the normal budget's plan for those days.
  const normalPerDay = (deal.monthlyBudget ?? 0) / daysBetween(`${today.slice(0, 8)}01`, lastDay(today));
  const want = x.amount - 300 + normalPerDay * daysBetween(x.start, x.end);
  let known = 0;
  for (let d = x.start; d < today; d = addDays(d, 1)) known += fakeDaySpend(seed.windsor!.accountId, d);
  const rest = Math.round((want - known) * 100) / 100;
  if (rest < 0) return jsonResponse({ error: "This Extra has already spent too much to end $300 under." }, 409);
  await deps.testClock.set(addDays(x.end, 1));
  const { run } = await runDailyLoad(deps, { userId: user.id, wholeMonth: true, fakeVariant: `only:facebook:days:${seed.windsor!.accountId}=${today}..${x.end}:${rest}` });
  return jsonResponse({ today: addDays(x.end, 1), run }, 201);
});

function lastDay(day: string) {
  const [y, m] = day.split("-").map(Number);
  return `${day.slice(0, 8)}${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
}
