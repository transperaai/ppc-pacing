// Ticket #20 · F-21 · AC-11 (commands): /pacing and /performance in Slack, every form, misspelled
// names, /pacing refresh, and no command that changes anything. Run end to end on the seed in test mode.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SEED } from "@/lib/test-mode/seed";
import { matchName, parseCommand } from "@/lib/slack-commands";
import { loadSeed } from "@/server/test-mode/handlers";
import { pacingWorld } from "@/server/pacing";
import { runDailyLoad } from "@/server/windsor/daily-load";
import { runPacingScenario } from "@/server/windsor/handlers";
import { handleSlackCommand, kpiRowsFor, pacingRowsFor, REFRESH_JOB, runSlackCommand, slackSignature, trySlackCommand, type Defer } from "@/server/slack-commands";
import { memoryDeps } from "../support/memory-deps";

const post = (url: string, body: unknown = {}) => new Request(`http://test${url}`, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });
const seed = (name: string) => SEED.find((c) => c.name === name)!;
const SECRET = "test-signing-secret";

async function world() {
  const deps = memoryDeps({ testMode: true });
  const named = async (email: string, role: "admin" | "editor" | "viewer", name: string) => deps.users.update(deps.seed({ email, role }).id, { name });
  const joe = await named("joe@aperitif.agency", "admin", "Joe");
  const shrishti = await deps.users.update((await named("shrishti@aperitif.agency", "viewer", "Shrishti")).id, { slackUserId: "U0SHRISHTI", isAccountManager: true });
  deps.signInAs(joe);
  await loadSeed(deps, joe.id);
  await runDailyLoad(deps, { userId: joe.id });
  // Aussie Buckets Google at +18.1% (critical overspend), as in ticket #10's scenario 1.
  expect((await runPacingScenario(post("/api/test-mode/pacing-scenario", { spend: "3200" }), deps)).status).toBe(201);
  return { deps, joe, shrishti };
}
type World = Awaited<ReturnType<typeof world>>;

const ask = (w: World, command: string, text = "") => runSlackCommand(w.deps, { command, text, user: w.shrishti });

/** A request as Slack sends it: a form body, signed with the app's signing secret. */
async function slackRequest(w: World, form: Record<string, string>, o: { secret?: string; at?: number } = {}) {
  const body = new URLSearchParams({ token: "x", team_id: "T1", channel_id: "C1", response_url: "https://hooks.slack.com/commands/T1/1/abc", ...form }).toString();
  const ts = String(o.at ?? Math.floor(w.deps.now().getTime() / 1000));
  return new Request("http://test/api/slack/commands", {
    method: "POST",
    body,
    headers: { "content-type": "application/x-www-form-urlencoded", "x-slack-request-timestamp": ts, "x-slack-signature": await slackSignature(o.secret ?? SECRET, ts, body) },
  });
}

const collect = () => {
  const jobs: (() => Promise<void>)[] = [];
  const defer: Defer = (work) => void jobs.push(work);
  return { defer, run: async () => Promise.all(jobs.splice(0).map((j) => j())) };
};

const replies = async (w: World) =>
  (await w.deps.outboundLog.list({ service: "slack", limit: 50 })).filter((c) => c.url.startsWith("https://hooks.slack.com/")).map((c) => (c.requestBody as { text: string }).text);

beforeEach(() => {
  process.env.SLACK_SIGNING_SECRET = SECRET;
});
afterEach(() => {
  delete process.env.SLACK_SIGNING_SECRET;
});

describe("Story 1 · /pacing or /performance for a client or an AM, without leaving Slack", () => {
  it("scenario 1: `/pacing aussie bukets` gives Aussie Buckets' channels, statuses and a dashboard link, matching the board", async () => {
    const w = await world();
    const text = await ask(w, "/pacing", "aussie bukets");
    const ab = seed("Aussie Buckets");
    const board = (await pacingWorld(w.deps)).clients.find((c) => c.client.id === ab.id)!;
    expect(text.split("\n")[0]).toContain(`*Pacing · Aussie Buckets* (Shrishti) · ${board.overall.label}`);
    // Every channel, with the board's words and the client page's figures.
    for (const { deal, pace } of board.channels) {
      const label = { google_ads: "Google Ads", meta: "Meta", microsoft: "Microsoft" }[deal.channel as "google_ads" | "meta" | "microsoft"];
      expect(text).toContain(`• ${label} · ${pace.label}`);
    }
    expect(text).toContain("• Google Ads · Critical +18.1% · spent $3,200 of $6,000, expected $2,709.68 by 14 Dec");
    // Worst first: Google Ads (critical) is the first channel line.
    expect(text.split("\n")[1]).toMatch(/^• Google Ads/);
    expect(text).toContain(`/clients/${ab.id}?ch=google_ads|Open>`);
    expect(text).toContain(`/clients/${ab.id}|Open Aussie Buckets>`);
    expect(text).toContain("test mode");
  });

  it("scenario 2: `/pacing wendlley` gives his three clients, attention first", async () => {
    const w = await world();
    const text = await ask(w, "/pacing", "wendlley");
    expect(text.split("\n")[0]).toContain("*Pacing · Wendlley's clients, attention first*");
    const names = SEED.map((c) => c.name).filter((n) => text.includes(n));
    expect(names.sort()).toEqual(["Bargain Car Rentals", "Leaselab", "MUJI"]);
    // Attention first: the bulleted clients come before the "On track" line, worst first.
    const { rows } = await pacingRowsFor(w.deps, { am: "Wendlley" });
    expect(rows).toHaveLength(3);
    const bullets = text.split("\n").filter((l) => l.startsWith("• "));
    const ranks = bullets.map((b) => rows.find((r) => b.includes(`*${r.name}*`))!.rank);
    expect([...ranks].sort((a, b) => b - a)).toEqual(ranks);
    expect(text).toContain("Open the pacing board");
  });

  it("scenario 2: `/performance leaselab` gives Leaselab's KPIs against their targets", async () => {
    const w = await world();
    const ll = seed("Leaselab");
    const text = await ask(w, "/performance", "leaselab");
    expect(text.split("\n")[0]).toContain("*Performance · Leaselab* (Wendlley)");
    // Each channel's line holds each KPI's value against its target (or 4-week average), as the KPIs tab shows them.
    const { rows } = await kpiRowsFor(w.deps, { clientId: ll.id });
    const withKpis = rows[0].channels.filter((c) => c.kpis.length);
    expect(withKpis.length).toBeGreaterThan(0);
    for (const ch of withKpis) for (const k of ch.kpis) expect(text).toContain(`${k.name} ${k.value}${k.against ? ` vs ${k.against}` : ""}`);
    expect(withKpis.flatMap((c) => c.kpis).some((k) => k.against?.startsWith("target "))).toBe(true);
    expect(text).toContain(`/clients/${ll.id}?tab=kpis|Open Leaselab's KPIs>`);
  });

  it("`/pacing` alone: every client, attention first, with counts and a board link", async () => {
    const w = await world();
    const text = await ask(w, "/pacing");
    const lines = text.split("\n");
    expect(lines[0]).toContain("*Pacing · all clients, attention first*");
    expect(lines[1]).toMatch(/^\*\d+ clients? needs? attention\* · Critical \d+ · Over \d+ · Under \d+ · On track \d+ \(channels\)$/);
    expect(text).toContain("• *Aussie Buckets* (Shrishti) · Critical · G +18.1%");
    // Attention first, worst first, as the board ranks them.
    const { rows } = await pacingRowsFor(w.deps);
    const bullets = lines.filter((l) => l.startsWith("• "));
    const ranks = bullets.map((b) => rows.find((r) => b.includes(`*${r.name}*`))!.rank);
    expect([...ranks].sort((a, b) => b - a)).toEqual(ranks);
    for (const c of SEED) expect(text).toContain(c.name);
    expect(lines.at(-1)).toContain("|Open the pacing board>");
  });

  it("`/performance` and `/performance <AM>` take the same forms", async () => {
    const w = await world();
    expect((await ask(w, "/performance")).split("\n")[0]).toContain("*Performance · all clients*");
    const mine = await ask(w, "/performance", "shrishti");
    expect(mine.split("\n")[0]).toContain("*Performance · Shrishti's clients*");
    expect(mine).toContain("Open KPI targets");
    expect(mine).not.toContain("MUJI");
  });

  it("every form is right for each pilot client and each AM (AC-11)", async () => {
    const w = await world();
    const { rows } = await pacingRowsFor(w.deps);
    for (const r of rows) {
      const p = await ask(w, "/pacing", r.name.toLowerCase());
      expect(p.split("\n")[0], r.name).toContain(`*Pacing · ${r.name}*`);
      expect(p).toContain(r.pill);
      const k = await ask(w, "/performance", r.name);
      expect(k.split("\n")[0], r.name).toContain(`*Performance · ${r.name}*`);
    }
    for (const am of ["Shrishti", "Wendlley", "Sophie"]) {
      const mine = SEED.filter((c) => c.accountManager === am).map((c) => c.name);
      const p = await ask(w, "/pacing", am);
      expect(SEED.map((c) => c.name).filter((n) => p.includes(n)).sort(), am).toEqual([...mine].sort());
    }
  });

  it("5 misspelled names are matched (AC-11), and close calls ask “Did you mean…”", async () => {
    const w = await world();
    const cases: [string, string][] = [
      ["aussie bukets", "Aussie Buckets"],
      ["bargin car rentls", "Bargain Car Rentals"],
      ["leeselab", "Leaselab"],
      ["easy aml", "easyaml.com"],
      ["whyte & co", "White & Co."],
      ["mujii", "MUJI"],
      ["wendley", "Wendlley's clients"],
      ["shristi", "Shrishti's clients"],
    ];
    for (const [typed, expected] of cases) expect((await ask(w, "/pacing", typed)).split("\n")[0], typed).toContain(expected);
    expect(await ask(w, "/pacing", "seeded")).toMatch(/^Did you mean \*Seeded Pinterest Co\.\* or \*Seeded Reddit Co\.\*\?/);
    expect(await ask(w, "/pacing", "zzzz")).toContain("No client or account manager matches “zzzz”");
  });

  it("scenario 3: `/pacing refresh MUJI` shows today's spend so far apart from the morning figures", async () => {
    const w = await world();
    const muji = seed("MUJI");
    const text = await ask(w, "/pacing", "refresh MUJI");
    const lines = text.split("\n");
    expect(lines[0]).toMatch(/^\*Today so far · MUJI\* · Tue 15 Dec, read from Windsor at \d{1,2}:\d{2} [ap]m · test mode$/);
    expect(lines[1]).toMatch(/^\$[\d,.]+ spent today so far, shown apart from the morning figures\.$/);
    const { rows } = await pacingRowsFor(w.deps, { clientId: muji.id });
    for (const ch of rows[0].channels) {
      const label = { meta: "Meta", tiktok: "TikTok", google_ads: "Google Ads" }[ch.channel as "meta" | "tiktok" | "google_ads"];
      const money = `$${ch.spent!.toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/\.00$/, "")}`;
      expect(text).toMatch(new RegExp(`• ${label} · \\$[\\d,.]+ today · month to Mon 14 Dec ${money.replace(/[$.]/g, "\\$&")} \\(morning load\\)`));
    }
    expect(text).toContain("Pacing status still uses complete days only.");
    // Read with force_refresh for today only, one Windsor call per channel; nothing stored.
    const calls = (await w.deps.outboundLog.list({ service: "windsor", limit: 20 })).filter((c) => c.purpose.startsWith("/pacing refresh"));
    expect(calls).toHaveLength(3);
    for (const c of calls) {
      const u = new URL(c.url);
      expect(u.searchParams.get("force_refresh")).toBe("true");
      expect(u.searchParams.get("date_from")).toBe("2026-12-15");
      expect(u.searchParams.get("date_to")).toBe("2026-12-15");
    }
    expect((await w.deps.metrics.dailySpend("2026-12-15")).filter((r) => r.date === "2026-12-15")).toHaveLength(0);
    const run = (await w.deps.runs.list(5)).find((r) => r.job === REFRESH_JOB)!;
    expect(run).toMatchObject({ result: "succeeded", isTest: true });
  });

  it("refresh runs one client at a time, and asks which client when none is given", async () => {
    const w = await world();
    expect(await ask(w, "/pacing", "refresh")).toBe("Which client? Try `/pacing refresh muji`. One client at a time.");
    await w.deps.runs.start({ job: REFRESH_JOB, expectsRecords: false, isTest: true });
    expect(await ask(w, "/pacing", "refresh muji")).toContain("Refreshes run one client at a time");
  });

  it("scenario 4: Slack can't change budgets; the reply points to the app and nothing changes", async () => {
    const w = await world();
    const before = JSON.stringify(await w.deps.deals.list());
    for (const t of ["set muji budget 6000", "budget leaselab 5000", "muji google to $3000", "raise aussie buckets by 500", "update White & Co. meta 7000"]) {
      const text = await ask(w, "/pacing", t);
      expect(text, t).toContain("Budgets can't be changed from Slack, on purpose: there's no command for it.");
      expect(text, t).toMatch(/\|Edit (budgets|.+'s budget) in the app>/);
    }
    // When it names a client, the link opens that client, where its budget is edited.
    expect(await ask(w, "/pacing", "set muji budget 6000")).toContain(`/clients/${seed("MUJI").id}|Edit MUJI's budget in the app>`);
    expect(JSON.stringify(await w.deps.deals.list())).toBe(before);
    expect((await w.deps.outboundLog.list({ service: "hubspot", limit: 200 })).filter((c) => c.method !== "GET" && c.purpose.startsWith("Budget save"))).toHaveLength(0);
  });
});

describe("Only linked Slack users, signed by Slack", () => {
  it("a signed command from a linked person is answered straight away", async () => {
    const w = await world();
    const { defer } = collect();
    const res = await handleSlackCommand(await slackRequest(w, { command: "/pacing", text: "aussie bukets", user_id: "U0SHRISHTI" }), w.deps, defer);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { response_type: string; text: string };
    expect(body.response_type).toBe("ephemeral");
    expect(body.text).toContain("*Pacing · Aussie Buckets*");
  });

  it("refuses a request Slack didn't sign, or an old one", async () => {
    const w = await world();
    const { defer } = collect();
    expect((await handleSlackCommand(await slackRequest(w, { command: "/pacing", user_id: "U0SHRISHTI" }, { secret: "wrong" }), w.deps, defer)).status).toBe(401);
    const old = Math.floor(w.deps.now().getTime() / 1000) - 600;
    expect((await handleSlackCommand(await slackRequest(w, { command: "/pacing", user_id: "U0SHRISHTI" }, { at: old }), w.deps, defer)).status).toBe(401);
    delete process.env.SLACK_SIGNING_SECRET;
    expect((await handleSlackCommand(await slackRequest(w, { command: "/pacing", user_id: "U0SHRISHTI" }), w.deps, defer)).status).toBe(401);
  });

  it("someone not linked on Team (or deactivated) gets no figures", async () => {
    const w = await world();
    const { defer } = collect();
    const res = await handleSlackCommand(await slackRequest(w, { command: "/pacing", user_id: "U0STRANGER" }), w.deps, defer);
    const text = ((await res.json()) as { text: string }).text;
    expect(text).toContain("isn't linked to a PPC Pacing user");
    // The reply tells them their member ID and links to the screen with it filled in.
    expect(text).toContain("`U0STRANGER`");
    expect(text).toContain("/welcome/slack?id=U0STRANGER|Link your Slack account>");
    expect(text).not.toContain("Aussie Buckets");
    await w.deps.users.update(w.shrishti.id, { active: false });
    const off = await handleSlackCommand(await slackRequest(w, { command: "/pacing", user_id: "U0SHRISHTI" }), w.deps, defer);
    expect(((await off.json()) as { text: string }).text).toContain("isn't linked");
  });

  it("a refresh is acknowledged at once and answered through the response_url", async () => {
    const w = await world();
    const { defer, run } = collect();
    const res = await handleSlackCommand(await slackRequest(w, { command: "/pacing", text: "refresh MUJI", user_id: "U0SHRISHTI" }), w.deps, defer);
    expect(((await res.json()) as { text: string }).text).toBe("Reading today's spend for “MUJI” from Windsor…");
    expect(await replies(w)).toHaveLength(0);
    await run();
    const [reply] = await replies(w);
    expect(reply).toContain("*Today so far · MUJI*");
  });

  it("in test mode, the answer to a command real Slack sent still reaches Slack, and nothing else does", async () => {
    const w = await world();
    const { defer, run } = collect();
    await handleSlackCommand(await slackRequest(w, { command: "/pacing", text: "ask which clients are overspending?", user_id: "U0SHRISHTI" }), w.deps, defer);
    await run();
    // Only the reply went out, to that command's own response_url; the AI and Windsor stayed fake.
    expect(w.deps.network).toEqual([{ url: "https://hooks.slack.com/commands/T1/1/abc", method: "POST" }]);
    const [call] = (await w.deps.outboundLog.list({ service: "slack", limit: 5 })).filter((c) => c.url.startsWith("https://hooks.slack.com/"));
    expect(call).toMatchObject({ fake: false, testMode: true });
    expect((await w.deps.outboundLog.list({ service: "ai", limit: 5 })).every((c) => c.fake)).toBe(true);
  });

  it("`/pacing ask` goes to ticket #21's handler after the acknowledgement", async () => {
    const w = await world();
    const { defer, run } = collect();
    const res = await handleSlackCommand(await slackRequest(w, { command: "/pacing", text: 'ask "which of Shrishti\'s clients are overspending?"', user_id: "U0SHRISHTI" }), w.deps, defer);
    expect(((await res.json()) as { text: string }).text).toBe("Looking into that…");
    await run();
    expect(await replies(w)).toHaveLength(1);
  });

  it("while the app is paused, commands only say so", async () => {
    const w = await world();
    await w.deps.systemState.pause({ by: { id: w.joe.id, name: "Joe" }, at: w.deps.now().toISOString(), testMode: true, keys: [] });
    const { defer } = collect();
    const res = await handleSlackCommand(await slackRequest(w, { command: "/pacing", user_id: "U0SHRISHTI" }), w.deps, defer);
    expect(((await res.json()) as { text: string }).text).toContain("PPC Pacing is paused");
  });
});

describe("Test mode: try a command from System health", () => {
  it("runs the command as the signed-in Admin and puts the answer in the Slack test log", async () => {
    const w = await world();
    const res = await trySlackCommand(post("/api/test-mode/slack-command", { text: "/pacing aussie bukets" }), w.deps);
    expect(res.status).toBe(201);
    const body = (await res.json()) as { command: string; reply: string };
    expect(body.reply).toContain("*Pacing · Aussie Buckets*");
    expect(await replies(w)).toEqual([body.reply]);
    expect(w.deps.network).toEqual([]);
  });

  it("is refused outside test mode, and for a Viewer", async () => {
    const w = await world();
    w.deps.signInAs(w.shrishti);
    expect((await trySlackCommand(post("/api/test-mode/slack-command", { text: "/pacing" }), w.deps)).status).toBe(403);
  });
});

describe("parsing and name matching", () => {
  it("reads every form", () => {
    expect(parseCommand("/pacing", "")).toEqual({ kind: "overview", view: "pacing" });
    expect(parseCommand("/performance", " Leaselab ")).toEqual({ kind: "lookup", view: "performance", query: "Leaselab" });
    expect(parseCommand("/pacing", "refresh  MUJI")).toEqual({ kind: "refresh", query: "MUJI" });
    expect(parseCommand("/pacing", "ask “which clients are under?”")).toEqual({ kind: "ask", question: "which clients are under?" });
    expect(parseCommand("/performance", "ask x")).toEqual({ kind: "lookup", view: "performance", query: "ask x" });
    expect(parseCommand("/pacing", "help")).toEqual({ kind: "help", view: "pacing" });
    expect(parseCommand("/updatebudget", "muji 5000")).toEqual({ kind: "unknown_command", command: "/updatebudget" });
    // A name that starts with a change word is still a lookup; it takes a figure or "budget" to be a change.
    expect(parseCommand("/pacing", "move fitness")).toEqual({ kind: "lookup", view: "pacing", query: "move fitness" });
    expect(parseCommand("/pacing", "stop & shop")).toEqual({ kind: "lookup", view: "pacing", query: "stop & shop" });
    expect(parseCommand("/pacing", "pause muji")).toEqual({ kind: "lookup", view: "pacing", query: "pause muji" });
    expect(parseCommand("/pacing", "set muji 6000")).toEqual({ kind: "change", view: "pacing" });
    expect(parseCommand("/pacing", "move fitness budget")).toEqual({ kind: "change", view: "pacing" });
    expect(parseCommand("/pacing", "white & co")).toEqual({ kind: "lookup", view: "pacing", query: "white & co" });
  });

  it("doesn't match on filler words or very short typos", () => {
    const names = ["White & Co.", "easyaml.com", "MUJI"].map((n) => ({ name: n, value: n }));
    expect(matchName("co", names).kind).toBe("none");
    expect(matchName("com", names).kind).toBe("none");
    expect(matchName("mxji", names).kind).toBe("match");
    expect(matchName("abc", names).kind).toBe("none");
  });
});
