// Ticket #25 · AC-13 (watchdog) · F-28 · maintenance kit A17: the watchdog, outside Vercel,
// cuts the app off through a signed call. It only ever pauses; switching back on stays with
// the named approver.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadSeed } from "@/server/test-mode/handlers";
import { routerSignature } from "@/server/outbound/http";
import { switchBackOn } from "@/server/cut-off";
import { startWatchdogSpike, watchdogCutOff, WATCHDOG_SPIKE } from "@/server/watchdog-cut-off";
import { memoryDeps } from "../support/memory-deps";

const SECRET = "router-secret";
const URL_ = "https://ppc-pacing.vercel.app/api/system/watchdog-cut-off";

async function fromWatchdog(body: unknown, o: { secret?: string; ts?: number; build?: string; now: Date }) {
  const raw = JSON.stringify(body);
  const ts = String(o.ts ?? Math.floor(o.now.getTime() / 1000));
  return new Request(URL_, {
    method: "POST",
    body: raw,
    headers: { "content-type": "application/json", "x-aperitif-build": o.build ?? "ppc-pacing", "x-aperitif-timestamp": ts, "x-aperitif-signature": await routerSignature(o.secret ?? SECRET, ts, "POST", URL_, raw) },
  });
}

async function world(testMode = true) {
  const deps = memoryDeps({ testMode });
  const joe = await deps.users.update(deps.seed({ email: "joe@aperitif.agency", role: "admin" }).id, { name: "Joe" });
  const austin = await deps.users.update(deps.seed({ email: "austin@aperitif.agency", role: "admin" }).id, { name: "Austin" });
  deps.signInAs(joe);
  if (testMode) await loadSeed(deps, joe.id);
  return { deps, joe, austin, now: deps.records.clock.now };
}

const envBefore = { url: process.env.ALERT_ROUTER_URL, secret: process.env.ALERT_ROUTER_SECRET };
beforeAll(() => {
  process.env.ALERT_ROUTER_URL = "https://aperitif-alert-router.example.workers.dev";
  process.env.ALERT_ROUTER_SECRET = SECRET;
});
afterAll(() => {
  for (const [k, v] of [["ALERT_ROUTER_URL", envBefore.url], ["ALERT_ROUTER_SECRET", envBefore.secret]] as const) v === undefined ? delete process.env[k] : (process.env[k] = v);
});

describe("ticket #25 scenario 1: the watchdog pulls the plug", () => {
  it("a signed test-mode call is a drill: recorded, nothing paused, nobody signed out (production shares the database)", async () => {
    const { deps, now } = await world();
    const res = await watchdogCutOff(await fromWatchdog({ test: true, reason: "Watchdog: AI calls at 3,000 an hour, 50× normal." }, { now }), deps, SECRET);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ paused: false, drill: true });
    expect(await deps.systemState.get()).toMatchObject({ paused: false, signedOutBefore: null });
    expect(deps.records.sessionsEnded).toHaveLength(0);
    expect((await deps.healthChecks.latest()).find((c) => c.checkName === "watchdog_drill")).toMatchObject({ status: "green" });
    expect(await deps.outboundLog.list({ service: "openrouter" })).toEqual([]);
    expect(await deps.outboundLog.list({ service: "router" })).toEqual([]);
    expect(deps.network).toEqual([]);
  });

  it("a signed live call pauses the app as Watchdog, signs everyone out and disables the AI key, without a second Slack post; only the approver switches back on", async () => {
    const { deps, now, joe, austin } = await world(false);
    const res = await watchdogCutOff(await fromWatchdog({ test: false, reason: "Watchdog: AI spend at US$40 an hour." }, { now }), deps, SECRET);
    expect(res.status).toBe(201);
    const state = await deps.systemState.get();
    expect(state).toMatchObject({ paused: true, pausedByName: "Watchdog", pausedById: null, pausedInTestMode: false });
    expect(deps.records.sessionsEnded).toHaveLength(1);
    expect(await deps.outboundLog.list({ service: "router" })).toEqual([]);
    // A second call can't do anything else; nothing switches back on by itself.
    expect((await watchdogCutOff(await fromWatchdog({ test: false, reason: "again" }, { now }), deps, SECRET)).status).toBe(409);
    deps.signInAs(austin);
    expect((await switchBackOn(new Request("http://test/api/system/resume", { method: "POST" }), deps)).status).toBe(403);
    deps.signInAs(joe);
    expect((await switchBackOn(new Request("http://test/api/system/resume", { method: "POST" }), deps)).status).toBe(200);
  });

  it("refuses unsigned, wrongly signed, old and other builds' calls", async () => {
    const { deps, now } = await world();
    expect((await watchdogCutOff(await fromWatchdog({ test: true }, { now, secret: "wrong" }), deps, SECRET)).status).toBe(401);
    expect((await watchdogCutOff(await fromWatchdog({ test: true }, { now, ts: Math.floor(now.getTime() / 1000) - 600 }), deps, SECRET)).status).toBe(401);
    expect((await watchdogCutOff(await fromWatchdog({ test: true }, { now, build: "quote-builder" }), deps, SECRET)).status).toBe(401);
    expect((await watchdogCutOff(new Request(URL_, { method: "POST", body: "{}" }), deps, SECRET)).status).toBe(401);
    expect((await deps.systemState.get()).paused).toBe(false);
  });

  it("a test-mode drill never cuts off the live app", async () => {
    const { deps, now } = await world(false);
    const res = await watchdogCutOff(await fromWatchdog({ test: true, reason: "drill" }, { now }), deps, SECRET);
    expect(res.status).toBe(409);
    expect((await deps.systemState.get()).paused).toBe(false);
  });

  it("the AI spike drill sends a signed, test-only simulation to the watchdog", async () => {
    const { deps } = await world();
    const sent: { url: string; headers: Headers; body: string }[] = [];
    const f = (async (url: string, init: RequestInit) => {
      sent.push({ url, headers: new Headers(init.headers), body: String(init.body) });
      return Response.json({ simulating: true, until: "x" }, { status: 201 });
    }) as unknown as typeof fetch;
    const res = await startWatchdogSpike(deps, "Joe", f);
    expect(res.status).toBe(201);
    expect(sent).toHaveLength(1);
    expect(sent[0].url).toBe("https://aperitif-alert-router.example.workers.dev/v1/watchdog/simulate");
    expect(JSON.parse(sent[0].body)).toEqual({ test: true, ...WATCHDOG_SPIKE, by: "Joe" });
    const ts = sent[0].headers.get("x-aperitif-timestamp")!;
    expect(sent[0].headers.get("x-aperitif-signature")).toBe(await routerSignature(SECRET, ts, "POST", sent[0].url, sent[0].body));

    // Not in live mode.
    const live = await world(false);
    expect((await startWatchdogSpike(live.deps, "Joe", f)).status).toBe(409);
    expect(sent).toHaveLength(1);
  });
});
