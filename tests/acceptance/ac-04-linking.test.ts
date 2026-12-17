// Ticket #8 · F-01, F-02, F-03 · AC-04: Windsor accounts are linked to channel deals by a person.
// AC-04: suggested links shown, none applied without a confirm; two accounts on one deal are
//        added together; an unlinked account is flagged "Unmapped"; a deal with no account is
//        flagged "Budget but nothing to pace"; a deal with no channel stays "Needs setup".
import { describe, expect, it } from "vitest";
import { lineState } from "@/lib/client-state";
import { ignoredAccounts, matchScore, nothingToPace, suggestionFor, unmappedAccounts } from "@/lib/linking";
import { SEED, SEED_TODAY } from "@/lib/test-mode/seed";
import { buildSummary, loadSeed } from "@/server/test-mode/handlers";
import { checkNow, confirmLink, connectTestAccount, ignoreAccount, unlinkAccount } from "@/server/windsor/accounts";
import { runDailyLoad } from "@/server/windsor/daily-load";
import { memoryDeps } from "../support/memory-deps";

const post = (url: string, body: unknown = {}) =>
  new Request(`http://test${url}`, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });

const seedClient = (name: string) => SEED.find((c) => c.name === name)!;
const seedDeal = (name: string, channel: string) => seedClient(name).deals.find((d) => d.channel === channel)!;
const AUSSIE_GOOGLE = seedDeal("Aussie Buckets", "google_ads");
const BCR_GOOGLE = seedDeal("Bargain Car Rentals", "google_ads");
const EASY_LINKEDIN = seedDeal("easyaml.com", "linkedin");

/** Joe (Admin) in test mode with the seed loaded: every seeded deal's account linked, Windsor's list read. */
async function world(role: "admin" | "editor" | "viewer" = "admin") {
  const deps = memoryDeps({ testMode: true });
  const joe = deps.seed({ email: "joe@aperitif.agency", role: "admin" });
  deps.signInAs(joe);
  await loadSeed(deps, joe.id);
  const shrishti = deps.seed({ email: "shrishti@aperitif.agency", role });
  await deps.users.update(shrishti.id, { name: "Shrishti" });
  deps.signInAs(shrishti);
  return { deps, joe, shrishti };
}
type World = Awaited<ReturnType<typeof world>>;

const unmapped = async (deps: World["deps"]) => unmappedAccounts(await deps.windsorAccounts.list(), await deps.linkedAccounts.list(), deps.now());
const unlink = (deps: World["deps"], connector: string, accountId: string, reason = "Practising") => unlinkAccount(post("/api/links/unlink", { connector, accountId, reason }), deps);
const confirm = (deps: World["deps"], connector: string, accountId: string, dealId: string) => confirmLink(post("/api/links/confirm", { connector, accountId, dealId }), deps);

describe("Windsor's account list (ds-accounts)", () => {
  it("is read one connector at a time, never datasource=all, and lists the seeded accounts", async () => {
    const { deps } = await world();
    const calls = (await deps.outboundLog.list({ service: "windsor", limit: 100 })).filter((c) => c.url.includes("/ds-accounts"));
    expect(calls).toHaveLength(8);
    for (const c of calls) {
      expect(new URL(c.url).searchParams.get("datasource")).not.toBe("all");
      expect(c.fake).toBe(true);
    }
    expect(deps.network).toEqual([]);
    const accounts = await deps.windsorAccounts.list();
    expect(accounts.find((a) => a.accountId === "412-873-1190")?.accountName).toBe("Aussie Buckets AU");
  });

  it("after the seed, only the accounts no deal claims are Unmapped", async () => {
    const { deps } = await world();
    expect((await unmapped(deps)).map((a) => a.accountName).sort()).toEqual(["Bargain Car Rentals NZ", "Harbour Physio", "easyaml.com US"]);
  });
});

describe("AC-04 · scenario 1: the app suggests, a person confirms", () => {
  it("Aussie Buckets AU is suggested against Aussie Buckets' Google deal with its score, and only Confirm links it", async () => {
    const { deps } = await world("editor");
    expect((await unlink(deps, "google_ads", "412-873-1190")).status).toBe(201);
    const clients = await deps.clients.list();
    const deals = await deps.deals.list();
    const account = (await unmapped(deps)).find((a) => a.accountId === "412-873-1190")!;
    expect(account).toBeTruthy();
    const s = suggestionFor(account, clients, deals, SEED_TODAY)!;
    expect(s.deal.id).toBe(AUSSIE_GOOGLE.id);
    expect(s.score).toBeGreaterThanOrEqual(0.9);
    expect(lineState(s.client, s.deal, { today: SEED_TODAY, hasLinkedAccount: false }).label).toBe("Budget but nothing to pace");

    // Checking Windsor and running the load never link anything on their own.
    await checkNow(post("/api/windsor/accounts/check"), deps);
    await runDailyLoad(deps, { userId: null });
    expect((await deps.linkedAccounts.list()).some((l) => l.accountId === "412-873-1190")).toBe(false);

    const res = await confirm(deps, "google_ads", "412-873-1190", AUSSIE_GOOGLE.id);
    expect(res.status).toBe(201);
    expect((await deps.linkedAccounts.list()).find((l) => l.accountId === "412-873-1190")?.dealId).toBe(AUSSIE_GOOGLE.id);
    const line = deps.records.log.at(-1)!;
    expect(line).toMatchObject({ source: "app", kind: "link", actorName: "Shrishti", before: "Unmapped", after: "Aussie Buckets · Google Ads", clientId: seedClient("Aussie Buckets").id });
    expect(line.reason).toMatch(/name match \d+%/);
  });

  it("refuses a deal on another channel, an account Windsor doesn't list, and an account that's already linked", async () => {
    const { deps } = await world();
    const meta = seedDeal("Bargain Car Rentals", "meta");
    expect((await confirm(deps, "google_ads", "581-990-4410", meta.id)).status).toBe(409);
    expect((await confirm(deps, "google_ads", "000-000-0000", BCR_GOOGLE.id)).status).toBe(404);
    expect((await confirm(deps, "google_ads", "412-873-1190", BCR_GOOGLE.id)).status).toBe(409);
  });

  it("only Editors and Admins can link, unlink, ignore or check Windsor (checked on the server)", async () => {
    const { deps } = await world("viewer");
    expect((await confirm(deps, "google_ads", "581-990-4410", BCR_GOOGLE.id)).status).toBe(403);
    expect((await unlink(deps, "google_ads", "412-873-1190")).status).toBe(403);
    expect((await ignoreAccount(post("/x", { connector: "facebook", accountId: "act_7712093345", ignored: true }), deps)).status).toBe(403);
    expect((await checkNow(post("/x"), deps)).status).toBe(403);
    expect(await deps.linkedAccounts.list()).toHaveLength(SEED.flatMap((c) => c.deals.filter((d) => d.windsor)).length);
  });

  it("unlinking needs a reason and is logged; the account goes back to Needs linking", async () => {
    const { deps } = await world();
    expect((await unlinkAccount(post("/x", { connector: "google_ads", accountId: "412-873-1190", reason: " " }), deps)).status).toBe(400);
    expect((await unlink(deps, "google_ads", "412-873-1190", "Wrong client")).status).toBe(201);
    expect(deps.records.log.at(-1)).toMatchObject({ kind: "link", action: "removed", before: "Aussie Buckets · Google Ads", after: "Unmapped", reason: "Wrong client" });
    expect((await unmapped(deps)).some((a) => a.accountId === "412-873-1190")).toBe(true);
  });
});

describe("AC-04 · scenario 2: spend never goes untracked (Unmapped)", () => {
  it("a Meta account no deal claims is listed as Unmapped in the summary until it's ignored; ignoring is logged and reversible", async () => {
    const { deps } = await world();
    expect((await buildSummary(deps, SEED_TODAY)).main).toContain("Harbour Physio (Meta act_7712093345)");
    expect(suggestionFor((await unmapped(deps)).find((a) => a.accountName === "Harbour Physio")!, await deps.clients.list(), await deps.deals.list(), SEED_TODAY)).toBeNull();
    // Still there the next day.
    expect((await buildSummary(deps, "2026-12-16")).main).toContain("Harbour Physio");

    const res = await ignoreAccount(post("/x", { connector: "facebook", accountId: "act_7712093345", ignored: true }), deps);
    expect(res.status).toBe(201);
    expect(deps.records.log.at(-1)).toMatchObject({ kind: "link", scopeLabel: "Ignored account", before: "Unmapped", after: "Ignored until 22 Dec" });
    expect((await buildSummary(deps, SEED_TODAY)).main).not.toContain("Harbour Physio");

    expect((await ignoreAccount(post("/x", { connector: "facebook", accountId: "act_7712093345", ignored: false }), deps)).status).toBe(201);
    expect(deps.records.log.at(-1)).toMatchObject({ before: "Ignored", after: "Unmapped" });
    expect((await buildSummary(deps, SEED_TODAY)).main).toContain("Harbour Physio");
  });

  it("Ignore only hides an account for 7 days: then it's back in Needs linking and the summary, and can be ignored again", async () => {
    const { deps } = await world();
    const ignore = () => ignoreAccount(post("/x", { connector: "facebook", accountId: "act_7712093345", ignored: true }), deps);
    expect((await ignore()).status).toBe(201);
    expect((await unmapped(deps)).some((a) => a.accountName === "Harbour Physio")).toBe(false);
    expect((await ignore()).status).toBe(409);

    // Six days on, still hidden.
    deps.records.clock.now = new Date(deps.now().getTime() + 6 * 86_400_000);
    expect((await unmapped(deps)).some((a) => a.accountName === "Harbour Physio")).toBe(false);
    expect(ignoredAccounts(await deps.windsorAccounts.list(), deps.now()).map((a) => a.accountName)).toEqual(["Harbour Physio"]);

    // Seven days after Ignore it comes back, with nobody pressing anything.
    deps.records.clock.now = new Date(deps.now().getTime() + 1 * 86_400_000);
    expect((await unmapped(deps)).some((a) => a.accountName === "Harbour Physio")).toBe(true);
    expect(ignoredAccounts(await deps.windsorAccounts.list(), deps.now())).toEqual([]);
    expect((await buildSummary(deps, "2026-12-22")).main).toContain("Harbour Physio (Meta act_7712093345)");

    // Ignoring it again hides it for another 7 days.
    expect((await ignore()).status).toBe(201);
    expect(deps.records.log.at(-1)).toMatchObject({ before: "Unmapped", after: "Ignored until 29 Dec" });
    expect((await unmapped(deps)).some((a) => a.accountName === "Harbour Physio")).toBe(false);
  });

  it("a linked account can't be ignored", async () => {
    const { deps } = await world();
    expect((await ignoreAccount(post("/x", { connector: "google_ads", accountId: "412-873-1190", ignored: true }), deps)).status).toBe(409);
  });
});

describe("AC-04 · scenario 3: a budget with nothing to pace is caught", () => {
  it("easyaml.com's LinkedIn with $1,200 and no account shows Budget but nothing to pace, and is in the summary", async () => {
    const { deps } = await world();
    await unlink(deps, "linkedin", "508812374");
    const clients = await deps.clients.list();
    const deals = await deps.deals.list();
    const linked = new Set((await deps.linkedAccounts.list()).map((l) => l.dealId));
    const easy = clients.find((c) => c.name === "easyaml.com")!;
    const li = deals.find((d) => d.id === EASY_LINKEDIN.id)!;
    expect(lineState(easy, li, { today: SEED_TODAY, hasLinkedAccount: linked.has(li.id) }).label).toBe("Budget but nothing to pace");
    expect(nothingToPace(clients, deals, linked, SEED_TODAY).map((x) => x.deal.id)).toEqual([EASY_LINKEDIN.id]);
    const s = await buildSummary(deps, SEED_TODAY);
    expect(s.main).toContain("Budget but nothing to pace (no Windsor account linked): easyaml.com LinkedIn $1,200");
    expect(s.threads.find((t) => t.am === "Shrishti")!.text).toContain("Budget but nothing to pace (link its Windsor account): easyaml.com LinkedIn $1,200");
  });

  it("a deal with no channel stays Needs setup, not Budget but nothing to pace", async () => {
    const { deps } = await world();
    const leaselab = (await deps.clients.list()).find((c) => c.name === "Leaselab")!;
    const other = (await deps.deals.list()).find((d) => d.clientId === leaselab.id && d.channel === null)!;
    expect(lineState(leaselab, other, { today: SEED_TODAY, hasLinkedAccount: false }).label).toBe("Needs setup");
  });
});

describe("AC-04 · scenario 4: two accounts on one channel add up", () => {
  it("with Bargain Car Rentals NZ confirmed on the Google deal, yesterday's Google is $300 + $200 = $500 against the one $15,000 budget", async () => {
    const { deps } = await world();
    const nz = (await unmapped(deps)).find((a) => a.accountName === "Bargain Car Rentals NZ")!;
    expect(suggestionFor(nz, await deps.clients.list(), await deps.deals.list(), SEED_TODAY)?.deal.id).toBe(BCR_GOOGLE.id);
    expect((await confirm(deps, "google_ads", nz.accountId, BCR_GOOGLE.id)).status).toBe(201);
    const { run } = await runDailyLoad(deps, { userId: null });
    expect(run.result).toBe("succeeded");
    const spend = await deps.metrics.dailySpend("2026-12-14");
    const bcr = spend.find((s) => s.clientId === seedClient("Bargain Car Rentals").id && s.channel === "google_ads" && s.date === "2026-12-14")!;
    expect(bcr.spend).toBe(500);
    const byAccount = await deps.metrics.spendByAccount("2026-12-14");
    expect(byAccount.find((a) => a.accountId === "581-204-3367")?.spend).toBe(300);
    expect(byAccount.find((a) => a.accountId === nz.accountId)?.spend).toBe(200);
    expect((await deps.deals.list()).filter((d) => d.clientId === seedClient("Bargain Car Rentals").id && d.channel === "google_ads").map((d) => d.monthlyBudget)).toEqual([15000]);
  });
});

describe("scenario 5: Check Windsor now", () => {
  it("an account connected in Windsor at 11:00 is in Needs linking straight after Check Windsor now, not waiting for 6:00", async () => {
    const { deps, joe } = await world("editor");
    deps.signInAs(joe);
    expect((await connectTestAccount(post("/x", { accountId: "619-552-8834" }), deps)).status).toBe(201);
    expect((await unmapped(deps)).some((a) => a.accountName === "MUJI Online Store")).toBe(false);
    const res = await checkNow(post("/api/windsor/accounts/check"), deps);
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({ added: 1, failed: [] });
    const muji = (await unmapped(deps)).find((a) => a.accountName === "MUJI Online Store")!;
    expect(suggestionFor(muji, await deps.clients.list(), await deps.deals.list(), SEED_TODAY)?.client.name).toBe("MUJI");
  });

  it("a connector Windsor can't answer is named in the run; the rest are still read", async () => {
    const { deps } = await world();
    const before = (await deps.windsorAccounts.list()).length;
    const { checkWindsorAccounts } = await import("@/server/windsor/accounts");
    const out = await checkWindsorAccounts(deps, { userId: null, fakeVariant: "connection_failed" });
    expect(out.failed).toHaveLength(8);
    expect(out.run.message).toMatch(/couldn't be read/);
    expect((await deps.windsorAccounts.list()).length).toBe(before);
  });

  it("resetting the seed disconnects test accounts and clears Ignore", async () => {
    const { deps, joe } = await world();
    deps.signInAs(joe);
    await connectTestAccount(post("/x", { accountId: "619-552-8834" }), deps);
    await checkNow(post("/x"), deps);
    await ignoreAccount(post("/x", { connector: "facebook", accountId: "act_7712093345", ignored: true }), deps);
    await loadSeed(deps, joe.id);
    expect((await unmapped(deps)).map((a) => a.accountName).sort()).toEqual(["Bargain Car Rentals NZ", "Harbour Physio", "easyaml.com US"]);
  });
});

describe("name matching", () => {
  it("scores close names high and unrelated names low, ignoring platform words", () => {
    expect(matchScore("Aussie Buckets AU", "Aussie Buckets")).toBeGreaterThanOrEqual(0.9);
    expect(matchScore("Aussie Buckets - Google Ads", "Aussie Buckets")).toBe(1);
    expect(matchScore("White & Co. Meta", "White & Co.")).toBe(1);
    expect(matchScore("Harbour Physio", "Aussie Buckets")).toBeLessThan(0.3);
  });
});
