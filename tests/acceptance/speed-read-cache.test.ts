import { describe, expect, it, vi } from "vitest";
import type { Client } from "@/lib/clients";
import { once, onceByArgs, withReadCache } from "@/server/read-cache";
import { pausedDecision, sessionSignedInAt } from "@/lib/paused";
import { loadSeed } from "@/server/test-mode/handlers";
import { runDailyLoad } from "@/server/windsor/daily-load";
import { pacingWorld } from "@/server/pacing";
import { kpiWorld } from "@/server/kpis";
import { winnersScan } from "@/server/winners";
import { memoryDeps } from "../support/memory-deps";

// Speed (17 Dec): a page view asks for each read once, and the proxy checks the session token
// locally. These pin that sharing never changes what a page sees, and the cut-off still works.

describe("reads shared within one page view", () => {
  it("asks once, however many callers", async () => {
    const fn = vi.fn(async () => 1);
    const shared = once(fn);
    await Promise.all([shared(), shared(), shared()]);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("asks again after a failure, so one hiccup doesn't break the rest of the page", async () => {
    let n = 0;
    const shared = once(async () => {
      if (n++ === 0) throw new Error("hiccup");
      return "ok";
    });
    await expect(shared()).rejects.toThrow("hiccup");
    await expect(shared()).resolves.toBe("ok");
  });

  it("keeps different questions apart", async () => {
    const fn = vi.fn(async (from: string) => from);
    const shared = onceByArgs(fn);
    expect(await shared("2026-12-01")).toBe("2026-12-01");
    expect(await shared("2026-11-01")).toBe("2026-11-01");
    expect(await shared("2026-12-01")).toBe("2026-12-01");
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("gives each caller its own copy, so sorting one can't reorder another's", async () => {
    const list = vi.fn(async () => [{ name: "b" }, { name: "a" }] as unknown as Client[]);
    const base = memoryDeps();
    const deps = withReadCache({ ...base, clients: { ...base.clients, list } });
    const first = await deps.clients.list();
    first.sort((x, y) => x.name.localeCompare(y.name));
    first[0].name = "changed";
    expect((await deps.clients.list()).map((c) => c.name)).toEqual(["b", "a"]);
    expect(list).toHaveBeenCalledTimes(1);
  });

  it("leaves writes alone", async () => {
    const base = memoryDeps();
    const deps = withReadCache(base);
    expect(deps.clients.setSizeBand).toBe(base.clients.setSizeBand);
    expect(deps.users.update).toBe(base.users.update);
  });
});

describe("cut-off with the session's own sign-in time (AC-13)", () => {
  const cutOff = { paused: false, signedOutBefore: "2026-12-17T05:00:00.000Z" };
  const amr = (iso: string) => ({ amr: [{ method: "oauth", timestamp: Date.parse(iso) / 1000 }] });

  it("reads the sign-in time from the token", () => {
    expect(sessionSignedInAt(amr("2026-12-17T04:00:00.000Z"))).toBe("2026-12-17T04:00:00.000Z");
    expect(sessionSignedInAt({ amr: [] })).toBeNull();
    expect(sessionSignedInAt(null)).toBeNull();
  });

  it("a session from before the cut-off is signed out; one from after carries on", () => {
    expect(pausedDecision("/", cutOff, { lastSignInAt: sessionSignedInAt(amr("2026-12-17T04:59:00.000Z")) })).toBe("sign-out");
    expect(pausedDecision("/", cutOff, { lastSignInAt: sessionSignedInAt(amr("2026-12-17T05:01:00.000Z")) })).toBe("continue");
  });
});

// Speed (17 Dec): a client page reads only its own client's spend and KPI figures, so it stays
// quick with 67+ clients. These pin that the client's own figures are the same either way.
describe("a client page reads only its own client's figures", () => {
  async function seeded() {
    const deps = memoryDeps({ testMode: true });
    const joe = deps.seed({ email: "joe@aperitif.agency", role: "admin" });
    deps.signInAs(joe);
    await loadSeed(deps, joe.id);
    await runDailyLoad(deps, { userId: joe.id });
    return deps;
  }

  it("gives the same spend, campaigns and KPI figures as reading every client and keeping one", async () => {
    const deps = await seeded();
    const client = (await deps.clients.list()).find((c) => c.name === "White & Co.")!;
    const dealIds = (await deps.deals.list()).filter((d) => d.clientId === client.id).map((d) => d.id);
    expect(await deps.metrics.dailySpend("2026-11-01", client.id)).toEqual((await deps.metrics.dailySpend("2026-11-01")).filter((r) => r.clientId === client.id));
    expect(await deps.metrics.campaignSpend("2026-12-01", dealIds)).toEqual((await deps.metrics.campaignSpend("2026-12-01")).filter((r) => dealIds.includes(r.dealId)));
    expect(await deps.metrics.kpiFigures("2026-11-01", client.id)).toEqual((await deps.metrics.kpiFigures("2026-11-01")).filter((r) => r.clientId === client.id));
    expect(await deps.metrics.campaignSpend("2026-12-01", [])).toEqual([]);
    expect(await deps.metrics.windowTotals("2026-12-01", "2026-12-14", client.id)).toEqual((await deps.metrics.windowTotals("2026-12-01", "2026-12-14")).filter((r) => r.clientId === client.id));
  });

  it("paces, reads KPIs and finds winners for one client exactly as the board and Winners do", async () => {
    const deps = await seeded();
    const all = await pacingWorld(deps);
    expect(all.clients.length).toBeGreaterThan(3);
    const allKpis = await kpiWorld(deps, { world: all });
    const allWins = await winnersScan(deps);
    expect(allWins.winners.length + allWins.near.length).toBeGreaterThan(0);
    for (const c of all.clients) {
      const one = await pacingWorld(deps, { clientId: c.client.id });
      expect(one.clients).toEqual([c]);
      const k = await kpiWorld(deps, { world: one, clientId: c.client.id });
      expect(k.clients).toEqual(allKpis.clients.filter((x) => x.client.id === c.client.id));
      const w = await winnersScan(deps, { clientId: c.client.id });
      expect(w.winners).toEqual(allWins.winners.filter((x) => x.clientId === c.client.id));
      expect(w.near).toEqual(allWins.near.filter((x) => x.clientId === c.client.id));
    }
  });
});
