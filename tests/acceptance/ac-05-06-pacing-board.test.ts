// Ticket #9 · F-14, F-24, F-06 · AC-05 (core), AC-06: the done scenarios on the seeded data,
// end to end: the seed, the morning load (fake Windsor), the HubSpot webhook, then the
// figures the board and the client page read (src/server/pacing.ts).
import { describe, expect, it } from "vitest";
import { formatVariance } from "@/lib/pacing";
import { SEED } from "@/lib/test-mode/seed";
import { portalAction } from "@/server/hubspot/handlers";
import { pacingWorld } from "@/server/pacing";
import { loadSeed } from "@/server/test-mode/handlers";
import { runDailyLoad } from "@/server/windsor/daily-load";
import { runPacingScenario } from "@/server/windsor/handlers";
import { memoryDeps } from "../support/memory-deps";

const post = (url: string, body: unknown = {}) =>
  new Request(`http://test${url}`, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });
const seed = (name: string) => SEED.find((c) => c.name === name)!;

async function world() {
  const deps = memoryDeps({ testMode: true });
  const joe = deps.seed({ email: "joe@aperitif.agency", role: "admin" });
  deps.signInAs(joe);
  await loadSeed(deps, joe.id);
  await runDailyLoad(deps, { userId: joe.id });
  return { deps, joe };
}
type World = Awaited<ReturnType<typeof world>>["deps"];

async function channel(deps: World, client: string, ch: string) {
  const w = await pacingWorld(deps);
  const c = w.clients.find((x) => x.client.name === client)!;
  return { world: w, client: c, pace: c.channels.find((x) => x.deal.channel === ch)!.pace };
}

const scenario = async (deps: World, spend: string) => {
  const res = await runPacingScenario(post("/api/test-mode/pacing-scenario", { spend }), deps);
  expect(res.status, JSON.stringify(await res.clone().json())).toBe(201);
};

describe("Story 1 · every client channel has a pacing line, a forecast and a status", () => {
  it("scenario 1: Aussie Buckets Google, $2,650 spent to 14 Dec: expected $2,709.68, −2.2%, On track", async () => {
    const { deps } = await world();
    const { pace, world: w } = await channel(deps, "Aussie Buckets", "google_ads");
    expect(w.today).toBe("2026-12-15");
    expect(w.dataTo).toBe("2026-12-14");
    expect(pace.kind).toBe("paced");
    expect(pace.pacing!.spent).toBe(2650);
    expect(pace.pacing!.expected).toBe(2709.68);
    expect(formatVariance(pace.pacing!.variance)).toBe("−2.2%");
    expect(pace.label).toBe("On track");
    expect(pace.pacing!.daysLeft).toBe(17);
  });

  it("scenario 2: the load with $2,900 gives Overpacing (+7.0%); with $3,200, Critical overspend (+18.1%)", async () => {
    const { deps } = await world();
    await scenario(deps, "2900");
    let { pace } = await channel(deps, "Aussie Buckets", "google_ads");
    expect(pace.pacing!.spent).toBe(2900);
    expect(pace.status).toBe("over");
    expect(pace.label).toBe("Over +7%");
    await scenario(deps, "3200");
    ({ pace } = await channel(deps, "Aussie Buckets", "google_ads"));
    expect(pace.pacing!.spent).toBe(3200);
    expect(pace.status).toBe("critical_over");
    expect(pace.label).toBe("Critical +18.1%");
    // The client row and header word it by the worst channel.
    const { client } = await channel(deps, "Aussie Buckets", "google_ads");
    expect(client.overall.label).toBe("Critical · G +18.1%");
    // Back to the seed's figures.
    await scenario(deps, "2650");
    ({ pace } = await channel(deps, "Aussie Buckets", "google_ads"));
    expect(pace.pacing!.spent).toBe(2650);
  });

  it("scenario 3: Google rises from $6,000 to $7,500 from 15 Dec with $2,700 spent: the plan runs at $282.35/day for 17 days", async () => {
    const { deps } = await world();
    await scenario(deps, "2700");
    const deal = seed("Aussie Buckets").deals.find((d) => d.channel === "google_ads")!;
    const res = await portalAction(post("/api/test-mode/hubspot", { action: "update_deal", dealId: deal.hubspotDealId, budget: 7500, webhook: "send" }), deps);
    expect(res.status).toBe(201);
    expect(await deps.budgetChanges.list("2026-12-01")).toMatchObject([{ dealId: deal.id, effectiveFrom: "2026-12-15", monthlyBudget: 7500, previousBudget: 6000, source: "hubspot" }]);
    const { pace } = await channel(deps, "Aussie Buckets", "google_ads");
    const p = pace.pacing!;
    expect(p.budget).toBe(7500);
    expect(p.spent).toBe(2700);
    expect(p.perDayNeeded).toBe(282.35);
    const plan = (d: string) => p.points.find((x) => x.date === d)!.plan;
    expect(plan("2026-12-15")).toBe(2982.35);
    expect(plan("2026-12-31")).toBe(7500);
    expect(p.points.filter((x) => x.date >= "2026-12-15")).toHaveLength(17);
    // The past is still judged on the plan it had: $2,700 against $2,709.68.
    expect(p.expected).toBe(2709.68);
  });

  it("scenario 5: spend is one combined figure per channel, never a split", async () => {
    const { deps } = await world();
    const { client } = await channel(deps, "White & Co.", "google_ads");
    for (const x of client.channels) {
      const s = seed("White & Co.").deals.find((d) => d.channel === x.deal.channel)!.windsor!.spendToDate;
      expect(x.pace.pacing!.spent).toBe(s);
    }
  });

  it("two linked accounts on one channel are added together", async () => {
    const { deps, joe } = await world();
    const bcr = seed("Bargain Car Rentals").deals.find((d) => d.channel === "google_ads")!;
    await deps.linkedAccounts.link({ dealId: bcr.id, connector: "google_ads", accountId: "581-990-4410", accountName: "Bargain Car Rentals NZ", linkedBy: joe.id });
    await scenario(deps, "2650"); // reads the whole month again, both accounts
    const { pace } = await channel(deps, "Bargain Car Rentals", "google_ads");
    expect(pace.pacing!.spent).toBe(6000 + 1850);
  });
});

describe("Story 2 · the board filters by AM and its counts match", () => {
  it("scenario 4: Wendlley's book is Bargain Car Rentals, Leaselab and MUJI, and every client has one tab", async () => {
    const { deps } = await world();
    const w = await pacingWorld(deps);
    const his = w.clients.filter((c) => c.client.accountManager === "Wendlley");
    expect(his.map((c) => c.client.name).sort()).toEqual(["Bargain Car Rentals", "Leaselab", "MUJI"]);
    const tabs = his.map((c) => c.overall.tab);
    expect(tabs.every((t) => t !== null)).toBe(true);
    const counts = { critical: 0, over: 0, under: 0, on_track: 0 };
    for (const t of tabs) counts[t!]++;
    expect(counts.critical + counts.over + counts.under + counts.on_track).toBe(his.length);
  });
});
