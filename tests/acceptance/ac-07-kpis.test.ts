// Ticket #17 · F-17, F-18 · AC-07: KPI alerts and KPI targets. The done scenarios run end to
// end on the seed (the morning load with fake Windsor, the KPI scenarios on System health),
// then the AC-07 cases run on the engine's plain functions for every KPI: a breach of target,
// a breach of the 4-week average (baseline-only KPI), inside the threshold, below minimum
// volume, one bad day only, and a client with no KPIs.
import { describe, expect, it } from "vitest";
import {
  DEFAULT_RULES,
  KPI_KEYS,
  KPIS,
  OVERALL,
  applyTemplate,
  emptySetup,
  formatKpi,
  readKpi,
  setupProgress,
  targetFromInput,
  type DayFigures,
  type KpiKey,
} from "@/lib/kpis";
import { SEED } from "@/lib/test-mode/seed";
import { SEED_KPIS } from "@/lib/test-mode/seed-kpis";
import { addDays } from "@/lib/windsor-load";
import type { Alert } from "@/server/deps";
import { applyKpiTemplate, saveKpiSetup } from "@/server/kpi-actions";
import { kpiWorld } from "@/server/kpis";
import { portalAction } from "@/server/hubspot/handlers";
import { loadSeed } from "@/server/test-mode/handlers";
import { runDailyLoad } from "@/server/windsor/daily-load";
import { runKpiScenario } from "@/server/windsor/handlers";
import { memoryDeps } from "../support/memory-deps";

const post = (url: string, body: unknown = {}) =>
  new Request(`http://test${url}`, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });
const seed = (name: string) => SEED.find((c) => c.name === name)!;
const channelsOf = (name: string) => seed(name).deals.flatMap((d) => (d.channel ? [d.channel] : []));

async function world() {
  const deps = memoryDeps({ testMode: true });
  const named = async (email: string, role: "admin" | "editor" | "viewer", name: string) => deps.users.update(deps.seed({ email, role }).id, { name });
  const joe = await named("joe@aperitif.agency", "admin", "Joe");
  const shrishti = await named("shrishti@aperitif.agency", "editor", "Shrishti");
  const viewer = await named("viewer@aperitif.agency", "viewer", "Vic");
  deps.signInAs(joe);
  await loadSeed(deps, joe.id);
  // A fresh seed has nothing loaded, so the first load also reads the earlier weeks (KPI baselines).
  await runDailyLoad(deps, { userId: joe.id });
  return { deps, joe, shrishti, viewer };
}
type World = Awaited<ReturnType<typeof world>>["deps"];

const scenario = async (deps: World, name: string) => {
  const res = await runKpiScenario(post("/api/test-mode/kpi-scenario", { scenario: name }), deps);
  expect(res.status, JSON.stringify(await res.clone().json())).toBe(201);
};
const kpiAlerts = async (deps: World, status: Alert["status"][] = ["open", "known"]) => (await deps.alerts.list({ status })).filter((a) => a.type.startsWith("kpi_"));
const setupOf = async (deps: World, name: string) => (await deps.kpis.list()).find((s) => s.clientId === seed(name).id) ?? emptySetup(seed(name).id);

describe("the seed", () => {
  it("has every seeded KPI within its threshold on the normal figures: no KPI alerts at all", async () => {
    const { deps } = await world();
    expect(await kpiAlerts(deps)).toEqual([]);
    const kw = await kpiWorld(deps);
    const states = kw.clients.flatMap((c) => c.channels.flatMap((ch) => ch.readings.map((r) => `${c.client.name} ${ch.channel} ${r.kpi} ${r.state}`)));
    expect(states.filter((s) => s.endsWith("breach") || s.endsWith("watch"))).toEqual([]);
    // Leaselab Google's CPA sits well inside its $80 target.
    const leaselab = kw.clients.find((c) => c.client.name === "Leaselab")!.channels.find((c) => c.channel === "google_ads")!.readings[0];
    expect(leaselab.kpi).toBe("cpa");
    expect(leaselab.value!).toBeLessThan(80);
  });

  it("shows 4 of 8 clients complete: a main KPI on every channel", async () => {
    const complete = SEED.filter((c) => setupProgress(SEED_KPIS.find((s) => s.clientId === c.id) ?? emptySetup(c.id), channelsOf(c.name)).complete).map((c) => c.name);
    expect(complete).toEqual(["Aussie Buckets", "MUJI", "White & Co.", "Seeded Pinterest Co."]);
  });
});

describe("Story 1 · set each client's KPIs quickly, with defaults by client type", () => {
  it("scenario 1: easyaml.com has no KPIs; Shrishti applies Lead gen with a reason: CPA, conversions, conversion rate and CTR on every channel, and the count goes up", async () => {
    const { deps, shrishti } = await world();
    const before = await setupOf(deps, "easyaml.com");
    expect(before.scopes).toEqual({});
    const completeCount = async () => {
      const setups = await deps.kpis.list();
      return SEED.filter((c) => setupProgress(setups.find((s) => s.clientId === c.id) ?? emptySetup(c.id), channelsOf(c.name)).complete).length;
    };
    expect(await completeCount()).toBe(4);

    deps.signInAs(shrishti);
    // No reason: refused.
    const noWhy = await applyKpiTemplate(post("/api/kpis/apply-template", { clientIds: [seed("easyaml.com").id], template: "lead_gen", reason: " " }), deps);
    expect(noWhy.status).toBe(400);
    const res = await applyKpiTemplate(post("/api/kpis/apply-template", { clientIds: [seed("easyaml.com").id], template: "lead_gen", reason: "Rollout: setting up Shrishti's clients" }), deps);
    expect(res.status, JSON.stringify(await res.clone().json())).toBe(200);

    const after = await setupOf(deps, "easyaml.com");
    expect(after.clientType).toBe("lead_gen");
    for (const ch of channelsOf("easyaml.com")) {
      expect(after.scopes[ch]!.kpis.map((l) => l.kpi).sort(), ch).toEqual(["conv", "cpa", "ctr", "cvr"]);
      expect(after.scopes[ch]!.main).toBe("cpa");
      expect(after.scopes[ch]!.kpis.every((l) => l.target === null)).toBe(true);
    }
    expect(await completeCount()).toBe(5);

    // Every change recorded with who, when, old, new and reason.
    const lines = deps.records.log.filter((e) => e.kind === "kpi" && e.clientId === seed("easyaml.com").id);
    expect(lines.length).toBe(channelsOf("easyaml.com").length + 2); // each channel, Overall, and the client type
    expect(lines.every((e) => e.actorName === "Shrishti" && e.reason === "Rollout: setting up Shrishti's clients" && e.at)).toBe(true);
    expect(lines.find((e) => e.subject === "easyaml.com · Google Ads")).toMatchObject({ before: "No KPIs", after: "CPA vs 4-wk avg (main) · CTR vs 4-wk avg · Conversions vs 4-wk avg · Conv. rate vs 4-wk avg" });
    // Applying again fills nothing.
    const again = await applyKpiTemplate(post("/api/kpis/apply-template", { clientIds: [seed("easyaml.com").id], template: "lead_gen", reason: "Again" }), deps);
    expect(again.status).toBe(409);
  });

  it("a template keeps existing KPIs and targets and fills only what's missing (Leaselab)", () => {
    const leaselab = SEED_KPIS.find((s) => s.clientId === seed("Leaselab").id)!;
    const after = applyTemplate(leaselab, "lead_gen", channelsOf("Leaselab"));
    expect(after.scopes.google_ads).toEqual({ main: "cpa", kpis: [{ kpi: "cpa", target: 80 }, { kpi: "conv", target: null }, { kpi: "cvr", target: null }, { kpi: "ctr", target: null }] });
    expect(after.scopes.meta!.kpis.find((l) => l.kpi === "ctr")!.target).toBe(0.035);
    expect(after.scopes.chatgpt!.main).toBe("cpa");
    expect(after.clientType).toBe("lead_gen");
    // A client already of another type keeps its type.
    expect(applyTemplate(SEED_KPIS.find((s) => s.clientId === seed("MUJI").id)!, "lead_gen", channelsOf("MUJI")).clientType).toBe("ecommerce");
  });

  it("sets a target with a reason; the change log has old and new; a Viewer can't", async () => {
    const { deps, shrishti, viewer } = await world();
    const cur = await setupOf(deps, "Leaselab");
    const scopes = { ...cur.scopes, google_ads: { main: "cpa" as const, kpis: [{ kpi: "cpa" as const, target: 70 }] } };
    deps.signInAs(viewer);
    expect((await saveKpiSetup(post("/api/kpis/save", { clientId: seed("Leaselab").id, clientType: cur.clientType, scopes, reason: "QBR" }), deps)).status).toBe(403);
    deps.signInAs(shrishti);
    expect((await saveKpiSetup(post("/api/kpis/save", { clientId: seed("Leaselab").id, clientType: cur.clientType, scopes, reason: "" }), deps)).status).toBe(400);
    const ok = await saveKpiSetup(post("/api/kpis/save", { clientId: seed("Leaselab").id, clientType: cur.clientType, scopes, reason: "Agreed CPA target with the client in the QBR" }), deps);
    expect(ok.status, JSON.stringify(await ok.clone().json())).toBe(200);
    const e = deps.records.log.filter((x) => x.kind === "kpi").at(-1)!;
    expect(e).toMatchObject({ subject: "Leaselab · Google Ads", scopeLabel: "KPIs and targets", before: "CPA $80.00 (main)", after: "CPA $70.00 (main)", actorName: "Shrishti", reason: "Agreed CPA target with the client in the QBR" });
    // A KPI that can't be set on the channel is refused.
    const bad = { ...scopes, meta: { main: "islost" as const, kpis: [{ kpi: "islost" as const, target: null }] } };
    expect((await saveKpiSetup(post("/api/kpis/save", { clientId: seed("Leaselab").id, clientType: cur.clientType, scopes: bad, reason: "x" }), deps)).status).toBe(400);
  });
});

describe("Story 2 · hear when a KPI drifts past its target for two days", () => {
  it("scenario 2: Leaselab Google CPA $100 vs $80 on 2 days in a row, 15 conversions: one KPI alert in Wendlley's thread naming Leaselab, Google, CPA $100 vs $80", async () => {
    const { deps } = await world();
    await scenario(deps, "leaselab_cpa_100");
    await scenario(deps, "leaselab_cpa_100");
    const open = await kpiAlerts(deps);
    expect(open).toHaveLength(1);
    const [a] = open;
    expect(a).toMatchObject({ type: "kpi_cpa", clientId: seed("Leaselab").id, channel: "google_ads", route: "thread", accountManager: "Wendlley", status: "open", timesSeen: 2 });
    expect(a.ref).toMatch(/^KP-\d+$/);
    expect(a.title).toBe("KPI alert: CPA on Google Ads");
    expect(a.detail).toBe("CPA $100.00 over the last 7 days vs target $80.00: 25% worse, 2 days in a row (15 conversions).");
    // KPIs match to 2 decimals: the reading the screens show is the same $100.00.
    const r = (await kpiWorld(deps, { clientId: seed("Leaselab").id })).clients[0].channels.find((c) => c.channel === "google_ads")!.readings[0];
    expect(formatKpi("cpa", r.value)).toBe("$100.00");
    expect(r.days.map((d) => [d.end, formatKpi("cpa", d.value), d.volume])).toEqual([
      ["2026-12-13", "$100.00", 15],
      ["2026-12-14", "$100.00", 15],
    ]);
    // Back to normal figures: it closes with the reason.
    await scenario(deps, "normal");
    const closed = (await deps.alerts.list({ status: "closed" })).find((x) => x.id === a.id)!;
    expect(closed.closedReason).toMatch(/^Cleared on the load to 14 Dec: CPA \$\d+\.\d\d is back within 20% of target \$80\.00\.$/);
  });

  it("scenario 3: the same breach with only 6 conversions: no alert", async () => {
    const { deps } = await world();
    await scenario(deps, "leaselab_cpa_100_low");
    expect(await kpiAlerts(deps)).toEqual([]);
    const r = (await kpiWorld(deps, { clientId: seed("Leaselab").id })).clients[0].channels.find((c) => c.channel === "google_ads")!.readings[0];
    expect([formatKpi("cpa", r.value), r.volume, r.state]).toEqual(["$100.00", 6, "low"]);
  });

  it("scenario 4: MUJI Meta CTR on with no target drops 25% below its 4-week average for 2 days: a KPI alert against the 4-week average", async () => {
    const { deps } = await world();
    await scenario(deps, "muji_ctr_drop");
    const open = await kpiAlerts(deps);
    expect(open.map((a) => [a.type, a.channel])).toEqual([["kpi_ctr", "meta"]]);
    expect(open[0].clientId).toBe(seed("MUJI").id);
    expect(open[0].detail).toMatch(/^CTR \d+\.\d\d% over the last 7 days vs its 4-week average \d+\.\d\d%: 2[4-6]% worse, 2 days in a row \([\d,]+ impressions\)\.$/);
  });

  it("switching the KPI off closes its alert straight away; a Paused channel raises none", async () => {
    const { deps, joe } = await world();
    await scenario(deps, "leaselab_cpa_100");
    const cur = await setupOf(deps, "Leaselab");
    const scopes = { ...cur.scopes, google_ads: { main: "conv" as const, kpis: [{ kpi: "conv" as const, target: null }] } };
    deps.signInAs(joe);
    const ok = await saveKpiSetup(post("/api/kpis/save", { clientId: seed("Leaselab").id, clientType: cur.clientType, scopes, reason: "Watch conversions instead" }), deps);
    expect(ok.status).toBe(200);
    expect((await kpiAlerts(deps)).filter((a) => a.type === "kpi_cpa")).toEqual([]);

    // Paused in HubSpot: KPIs show, but raise nothing.
    const { deps: d2 } = await world();
    const deal = seed("MUJI").deals.find((x) => x.channel === "meta")!;
    const paused = await portalAction(post("/api/test-mode/hubspot", { action: "update_deal", dealId: deal.hubspotDealId, ppcStatus: "paused", webhook: "send" }), d2);
    expect(paused.status, JSON.stringify(await paused.clone().json())).toBe(201);
    await scenario(d2, "muji_ctr_drop");
    expect(await kpiAlerts(d2)).toEqual([]);
  });
});

/* ---------------- AC-07 cases on the plain functions, for every KPI ---------------- */

const END = "2026-12-14";
type Day = Omit<DayFigures, "date">;
const NORMAL: Day = { spend: 100, impressions: 5000, clicks: 150, conversions: 3, value: 300, lostWeighted: 0.1 * 5000, lostImpressions: 5000, freqWeighted: 1.5 * 5000, freqImpressions: 5000 };

/** Scale the figures so one KPI moves by `factor` (2 = double), keeping the others' volume. */
function shift(k: KpiKey, d: Day, factor: number): Day {
  switch (k) {
    case "cpa":
    case "cpc":
    case "cpm":
      return { ...d, spend: d.spend * factor };
    case "roas":
    case "value":
      return { ...d, value: (d.value ?? 0) * factor };
    case "ctr":
      return { ...d, clicks: d.clicks * factor };
    case "conv":
      return { ...d, conversions: d.conversions * factor, value: d.value };
    case "cvr":
      return { ...d, conversions: d.conversions * factor };
    case "islost":
      return { ...d, lostWeighted: d.lostWeighted * factor };
    case "freq":
      return { ...d, freqWeighted: d.freqWeighted * factor };
  }
}

/** 42 days to 14 Dec: normal, then the last `n` days moved so the KPI is `worse` (0.3 = 30% worse) over the window. */
function figures(k: KpiKey, worse: number, n: number, o: { volume?: number } = {}): Map<string, DayFigures> {
  const out = new Map<string, DayFigures>();
  const factor = KPIS[k].worse === "higher" ? 1 + worse : 1 - worse;
  for (let i = 41; i >= 0; i--) {
    const date = addDays(END, -i);
    let d = { ...NORMAL };
    if (o.volume !== undefined) d = { ...d, conversions: o.volume / 7, impressions: (o.volume / 7) * 100, lostImpressions: (o.volume / 7) * 100, freqImpressions: (o.volume / 7) * 100, clicks: (o.volume / 7) * 3, lostWeighted: (o.volume / 7) * 10, freqWeighted: (o.volume / 7) * 150 };
    // The window to the last day, and the one to the day before, are both moved when n >= 8.
    if (i < n) d = shift(k, d, factor);
    out.set(date, { date, ...d });
  }
  return out;
}

const normalValue = (k: KpiKey) => readKpi(k, null, figures(k, 0, 0), END).value!;

describe("AC-07 · every KPI follows the rule", () => {
  for (const k of KPI_KEYS) {
    describe(KPIS[k].name, () => {
      const worseTarget = (by: number) => (KPIS[k].worse === "higher" ? normalValue(k) / (1 + by) : normalValue(k) / (1 - by));
      it("breach of target, 2 days in a row: alerts", () => {
        expect(readKpi(k, worseTarget(0.25), figures(k, 0, 0), END).state).toBe("breach");
      });
      it("inside the threshold (15% worse than target): no alert", () => {
        expect(readKpi(k, worseTarget(0.15), figures(k, 0, 0), END).state).toBe("ok");
      });
      it("breach of its 4-week average with no target (baseline only): alerts", () => {
        const r = readKpi(k, null, figures(k, 0.3, 8), END);
        expect(r.state).toBe("breach");
        expect(r.shownAgainst).toBe("baseline");
      });
      it("past the threshold on the last day only: watched, no alert", () => {
        // Only the window to 14 Dec is past: the window to 13 Dec has one normal day too many.
        const r = readKpi(k, null, figures(k, 0.6, 3), END);
        expect(r.days[1].breach || r.state === "ok").toBe(true);
        expect(r.state).not.toBe("breach");
      });
      it("below minimum volume: no alert", () => {
        const low = KPIS[k].volume === "conv" ? DEFAULT_RULES.minConversions - 1 : (DEFAULT_RULES.minImpressions - 100) / 100;
        const r = readKpi(k, worseTarget(0.5), figures(k, 0, 0, { volume: low }), END);
        expect(r.state).toBe("low");
      });
    });
  }
  it("a client with no KPIs gets pacing alerts only (nothing to read)", () => {
    expect(setupProgress(emptySetup("x"), ["google_ads"])).toMatchObject({ complete: false, have: 0 });
    expect(Object.keys(emptySetup("x").scopes)).toEqual([]);
  });
  it("Overall can't hold IS lost or frequency; typed targets read back as stored", () => {
    expect(applyTemplate(emptySetup("x"), "awareness", ["meta"]).scopes[OVERALL]!.kpis.map((l) => l.kpi)).toEqual(["cpm", "ctr"]);
    expect(targetFromInput("ctr", "1.8%")).toBe(0.018);
    expect(targetFromInput("cpa", "$80")).toBe(80);
    expect(targetFromInput("cpa", "")).toBeNull();
    expect(Number.isNaN(targetFromInput("cpa", "-5")!)).toBe(true);
  });
});
