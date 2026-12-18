// Ticket #11 · F-15, F-25 · maintenance kit A14: every alert goes out through Aperitif's
// shared alert router (transperaai/aperitif-shared-services, on Cloudflare). The router's
// own behaviour (layout, dedupe, open-alerts list, Slack) is tested in that repo; here:
// what the app sends, that it's signed the way the router checks, that test mode never
// leaves the app and answers as the router would, and that closing an alert tells the router.
import { describe, expect, it } from "vitest";
import { fakeRouterAnswer, routerText, type RouterAlert } from "@/lib/alert-router";
import { SEED } from "@/lib/test-mode/seed";
import { resolveAlert } from "@/server/alert-actions";
import { sendTestAlert, TEST_ALERT_REF } from "@/server/alert-router-test";
import { createOutbound, routerSignature, type NewOutboundCall, type OutboundCall } from "@/server/outbound/http";
import { loadSeed } from "@/server/test-mode/handlers";
import { runDailyLoad } from "@/server/windsor/daily-load";
import { runPacingScenario } from "@/server/windsor/handlers";
import { memoryDeps } from "../support/memory-deps";

const post = (url: string, body: unknown = {}) =>
  new Request(`http://test${url}`, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });
const seed = (name: string) => SEED.find((c) => c.name === name)!;

async function world(testMode = true) {
  const deps = memoryDeps({ testMode });
  const named = async (email: string, role: "admin" | "editor" | "viewer", name: string) => deps.users.update(deps.seed({ email, role }).id, { name });
  const joe = await named("joe@aperitif.agency", "admin", "Joe");
  const shrishti = await named("shrishti@aperitif.agency", "editor", "Shrishti");
  deps.signInAs(joe);
  if (testMode) {
    await loadSeed(deps, joe.id);
    await runDailyLoad(deps, { userId: joe.id });
  }
  return { deps, joe, shrishti };
}

const routerCalls = async (deps: Awaited<ReturnType<typeof world>>["deps"]) => deps.outboundLog.list({ service: "router", limit: 500 });

describe("Story 1 · every alert looks the same in Slack and arrives once", () => {
  it("scenario 1: the test Critical overspend for Aussie Buckets sent twice: one post, in the alert layout (issue 61), with its reference", async () => {
    const { deps } = await world();
    const first = await sendTestAlert(post("/api/alert-router/test"), deps);
    expect(first.status).toBe(201);
    const a = await first.json();
    expect(a).toMatchObject({ ref: TEST_ALERT_REF, status: "posted", count: 1, message: "Posted to the test Slack channel as PA-TEST." });
    const lines = (a.text as string).split("\n");
    expect(lines[0]).toBe("🧪 🔴 *Test alert · Critical overspend · Aussie Buckets · Google Ads*");
    expect(lines).toContain("*18.1% over pace*");
    expect(lines).toContain("Spent this month: *$3,200* · expected $2,709.68 by now");
    expect(lines.at(-2)).toMatch(new RegExp(`^<https?://.+/clients/${seed("Aussie Buckets").id}\\|Open in PPC Pacing> · <https://ads.google.com/aw/overview\\|Open in Google Ads> · PA-TEST · since \\d{1,2}:\\d\\d[ap]m$`));
    expect(lines.at(-1)).toBe("`/pacing Aussie Buckets` · enter to see client's pacing on every channel");

    const second = await (await sendTestAlert(post("/api/alert-router/test"), deps)).json();
    expect(second).toMatchObject({ ref: TEST_ALERT_REF, status: "duplicate", count: 2, message: "Counted as a repeat of PA-TEST (2 times), not posted again." });
    const posted = (await routerCalls(deps)).filter((c) => (c.requestBody as RouterAlert).ref === TEST_ALERT_REF && (c.responseBody as { status: string }).status === "posted");
    expect(posted).toHaveLength(1);
    // Test mode: nothing left the app.
    expect(deps.network).toEqual([]);
  });

  it("a real alert goes through the router: the Critical overspend tags Shrishti, links to the alert and ends with /pacing", async () => {
    const { deps } = await world();
    const res = await runPacingScenario(post("/api/test-mode/pacing-scenario", { spend: "3200" }), deps);
    expect(res.status).toBe(201);
    const calls = (await routerCalls(deps)).filter((c) => (c.requestBody as RouterAlert).title === "Critical overspend · Aussie Buckets · Google Ads");
    expect(calls).toHaveLength(1);
    const sent = calls[0].requestBody as RouterAlert;
    expect(sent).toMatchObject({ source: "app", test: true, severity: "critical", command: "/pacing Aussie Buckets", mentions: ["Shrishti"] });
    expect(sent.ref).toMatch(/^PA-\d+$/);
    expect(sent.link).toContain(`/clients/${seed("Aussie Buckets").id}?tab=alerts&alert=${sent.ref}`);
    const text = (calls[0].responseBody as { text: string }).text.split("\n");
    expect(text.slice(0, 4)).toEqual(["🧪 🔴 *Critical overspend · Aussie Buckets · Google Ads*", "@Shrishti", "", "*18.1% over pace*"]);
    expect(text).toContain("Spent this month: *$3,200* · expected $2,709.68 by now");
    expect(text.find((l) => l.startsWith("Month-end forecast:"))).toMatch(/^Month-end forecast: \*\$[\d,.]+\* of the \$6,000 budget \(\d+%\)$/);
    expect(deps.network).toEqual([]);
  });

  it("closing an alert tells the router, so its open-alerts list matches the Alerts log", async () => {
    const { deps } = await world();
    await runPacingScenario(post("/api/test-mode/pacing-scenario", { spend: "3200" }), deps);
    const alert = (await deps.alerts.list({ status: "open" })).find((a) => a.type === "critical_overspend")!;
    const res = await resolveAlert(post("/api/alerts/resolve", { id: alert.id }), deps);
    expect(res.status).toBe(200);
    const close = (await routerCalls(deps)).find((c) => c.url.endsWith("/v1/alerts/close"))!;
    expect(close.requestBody).toMatchObject({ ref: alert.ref, test: true, reason: "Resolved by Joe." });
    expect(close.responseBody).toMatchObject({ ref: alert.ref, status: "closed" });
  });

  it("only Admins can send the test alert", async () => {
    const { deps, shrishti } = await world();
    deps.signInAs(shrishti);
    expect((await sendTestAlert(post("/api/alert-router/test"), deps)).status).toBe(403);
  });
});

describe("live mode: signed the way the router checks", () => {
  it("signs with the router contract (the same pinned value as aperitif-shared-services/test/contract.test.ts)", async () => {
    expect(await routerSignature("contract-secret", "1765738920", "POST", "https://router.example/v1/alerts", '{"ref":"PA-TEST"}')).toBe(
      "v1=a37838b50e2434dec0ca432c5881393b0bc1c078f93e5f7eec9e140bb1603e7e",
    );
  });

  it("sends the build, a fresh timestamp and the signature of exactly the body it sends", async () => {
    const seen: { url: string; headers: Record<string, string>; body: string }[] = [];
    const calls: OutboundCall[] = [];
    const outbound = createOutbound({
      testMode: async () => false,
      fetch: (async (url: string, init: RequestInit) => {
        seen.push({ url, headers: init.headers as Record<string, string>, body: init.body as string });
        return new Response(JSON.stringify({ ref: "PA-1", status: "posted", count: 1, slackTs: "1.2" }), { status: 201 });
      }) as unknown as typeof fetch,
      fakes: () => null,
      log: {
        write: async (c: NewOutboundCall) => (calls.push({ ...c, id: calls.length + 1, at: new Date().toISOString() }), calls.at(-1)!),
        get: async () => null,
        list: async () => calls,
      },
      credentials: () => ({ router: "router-secret" }),
    });
    await outbound.call({ service: "router", method: "POST", url: "https://router.example/v1/alerts", body: { ref: "PA-1" }, purpose: "test" });
    const [{ headers, body }] = seen;
    expect(headers["x-aperitif-build"]).toBe("ppc-pacing");
    expect(Math.abs(Number(headers["x-aperitif-timestamp"]) - Date.now() / 1000)).toBeLessThan(5);
    expect(headers["x-aperitif-signature"]).toBe(await routerSignature("router-secret", headers["x-aperitif-timestamp"], "POST", "https://router.example/v1/alerts", body));
    expect(headers.authorization).toBeUndefined();
    // The secret never reaches the log.
    expect(JSON.stringify(calls)).not.toContain("router-secret");
  });

  it("refuses to send a live test alert when the router isn't connected", async () => {
    const { deps } = await world(false);
    const res = await sendTestAlert(post("/api/alert-router/test"), deps);
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/isn't connected yet/);
  });
});

describe("the app's copy of the router's layout matches the router", () => {
  const alert: RouterAlert = {
    source: "app",
    test: true,
    ref: "CO-1",
    title: "Critical overspend: Aussie Buckets Google Ads is 18.1% over pace ($3,200 spent, $2,710 expected to 14 Dec)",
    severity: "critical",
    link: "https://ppc-pacing.vercel.app/clients/aussie-buckets?tab=alerts&alert=CO-1",
    command: "/pacing Aussie Buckets",
    mentions: [],
  };

  it("gives the same lines as aperitif-shared-services/test/router.test.ts", () => {
    expect(routerText(alert, { firstSeen: "2026-12-14T19:02:00.000Z", count: 1, now: "2026-12-14T19:02:00.000Z" }).split("\n")).toEqual([
      "🧪 🔴 *PPC Pacing: Critical overspend: Aussie Buckets Google Ads is 18.1% over pace ($3,200 spent, $2,710 expected to 14 Dec)*",
      "",
      "<https://ppc-pacing.vercel.app/clients/aussie-buckets?tab=alerts&alert=CO-1|Open> · CO-1 · since 6:02am",
      "`/pacing Aussie Buckets`",
    ]);
    expect(routerText({ ...alert, mentions: ["U07SHRISHTI", "Sophie"] }, { firstSeen: "2026-12-14T19:02:00.000Z", count: 1, now: "2026-12-14T19:02:00.000Z" }).split("\n")[1]).toBe("<@U07SHRISHTI> @Sophie");
    // With our own layout (the router's "a build's own layout" test).
    const layout = {
      icon: "🔴",
      body: "*18.1% over pace*\nSpent yesterday: *$412.50*",
      links: [
        { text: "Open in PPC Pacing", url: "https://ppc-pacing.vercel.app/clients/a" },
        { text: "Open in Google Ads", url: "https://ads.google.com/aw/overview?__e=5812043367" },
      ],
      commandHint: "enter to see client's pacing on every channel",
    };
    expect(
      routerText({ ...alert, title: "Critical overspend · Aussie Buckets · Google Ads", mentions: ["U07SHRISHTI"], layout }, { firstSeen: "2026-12-14T19:02:00.000Z", count: 1, now: "2026-12-14T19:02:00.000Z" }).split("\n"),
    ).toEqual([
      "🧪 🔴 *Critical overspend · Aussie Buckets · Google Ads*",
      "<@U07SHRISHTI>",
      "",
      "*18.1% over pace*",
      "Spent yesterday: *$412.50*",
      "",
      "<https://ppc-pacing.vercel.app/clients/a|Open in PPC Pacing> · <https://ads.google.com/aw/overview?__e=5812043367|Open in Google Ads> · CO-1 · since 6:02am",
      "`/pacing Aussie Buckets` · enter to see client's pacing on every channel",
    ]);
  });

  it("counts repeats inside the window and posts again after it, as the router does", () => {
    const t0 = "2026-12-14T19:02:00.000Z";
    const later = (m: number) => new Date(Date.parse(t0) + m * 60_000).toISOString();
    expect(fakeRouterAnswer(alert, [], t0)).toMatchObject({ status: "posted", count: 1 });
    expect(fakeRouterAnswer(alert, [{ at: t0, ref: "CO-1", posted: true, closed: false }], later(1))).toMatchObject({ status: "duplicate", count: 2 });
    expect(fakeRouterAnswer(alert, [{ at: t0, ref: "CO-1", posted: true, closed: false }], later(61))).toMatchObject({ status: "posted", count: 2 });
    // After it closed, it starts again.
    expect(
      fakeRouterAnswer(alert, [{ at: later(2), ref: "CO-1", posted: false, closed: true }, { at: t0, ref: "CO-1", posted: true, closed: false }], later(3)),
    ).toMatchObject({ status: "posted", count: 1 });
  });
});
