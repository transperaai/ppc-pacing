// AC-12, ticket #22 (F-22, F-23): normal values on Settings are Admin only; Editors set a
// client's own values on its Settings tab, and "Use normal" undoes them, logged. Restore works
// from the Change log and from Settings' recent changes (one endpoint, checked on the server).
// Team: the escalation contacts and AM threads come from Team.
import { describe, expect, it } from "vitest";
import { CATALOGUE, SETTING_GROUPS } from "@/lib/settings/catalogue";
import { resolveSetting, type Target } from "@/lib/settings/resolve";
import { changedOrExcepted, clientNormal, exceptionsOf, matchesSearch, valueWithout } from "@/lib/settings/view";
import { clientsOf, isTheirClient } from "@/lib/team/people";
import { restoreChange, saveSetting } from "@/server/settings/handlers";
import { updateUser } from "@/server/team/handlers";
import { amThreads, escalationContacts, slackTag } from "@/server/team/recipients";
import { memoryDeps } from "../support/memory-deps";

const KEY = "pacing.criticalOverspend";
const json = (body: unknown, method = "POST") =>
  new Request("http://test/api", { method, body: JSON.stringify(body), headers: { "content-type": "application/json" } });

function world() {
  const deps = memoryDeps();
  const joe = deps.seed({ email: "joe@aperitif.agency", role: "admin" });
  deps.users.update(joe.id, { name: "Joe" });
  const wendlley = deps.seed({ email: "wendlley@aperitif.agency", role: "editor" });
  deps.users.update(wendlley.id, { name: "Wendlley" });
  const viewer = deps.seed({ email: "vi@aperitif.agency", role: "viewer" });
  const muji = deps.records.addClient({ name: "MUJI", sizeBand: "medium", channels: ["meta", "tiktok", "google_ads"], accountManager: "Wendlley" });
  const white = deps.records.addClient({ name: "White & Co.", sizeBand: "medium", channels: ["google_ads", "meta"], accountManager: "Sophie" });
  const pin = deps.records.addClient({ name: "Seeded Pinterest Co.", sizeBand: "small", channels: ["pinterest"], accountManager: "Sophie" });
  const save = (target: Target, value: unknown, reason = "Testing") => saveSetting(json({ key: KEY, target, value, reason }), deps);
  const restore = (id: number) => restoreChange(json(undefined), deps, { id: String(id) });
  return { deps, joe, wendlley, viewer, muji, white, pin, save, restore };
}

describe("normal values in one place, exceptions in another (done scenario 1)", () => {
  it("Wendlley (Editor) sets +25% for MUJI; it's MUJI's value, listed as an override with +15% beside it", async () => {
    const w = world();
    w.deps.signInAs(w.joe);
    await w.save({ scope: "global" }, 15, "Normal");
    w.deps.signInAs(w.wendlley);
    const res = await w.save({ scope: "client", clientId: w.muji.id }, 25, "Big sale this month");
    expect(res.status).toBe(201);

    const stored = await w.deps.settingsStore.list();
    expect(resolveSetting(KEY, stored, { clientId: w.muji.id, sizeBand: "medium" })).toEqual({ value: 25, from: "client" });
    const [override] = exceptionsOf(stored, KEY);
    expect(override.target).toEqual({ scope: "client", clientId: w.muji.id });
    expect(valueWithout(KEY, stored, override.target, "medium").value).toBe(15);
    expect(clientNormal(CATALOGUE.find((d) => d.key === KEY)!, stored, "medium").value).toBe(15);
    const [logged] = await w.deps.changeLog.list();
    expect(logged).toMatchObject({ actorName: "Wendlley", before: null, after: 25, reason: "Big sale this month", scopeLabel: "MUJI" });
  });

  it("“Use normal” removes MUJI's value, logged; MUJI is back on +15%", async () => {
    const w = world();
    w.deps.signInAs(w.joe);
    await w.save({ scope: "global" }, 15, "Normal");
    w.deps.signInAs(w.wendlley);
    await w.save({ scope: "client", clientId: w.muji.id }, 25);
    const res = await w.save({ scope: "client", clientId: w.muji.id }, null, "Back to normal");
    expect(res.status).toBe(201);
    const stored = await w.deps.settingsStore.list();
    expect(resolveSetting(KEY, stored, { clientId: w.muji.id, sizeBand: "medium" })).toEqual({ value: 15, from: "global" });
    expect(exceptionsOf(stored)).toHaveLength(0);
    const [logged] = await w.deps.changeLog.list();
    expect(logged).toMatchObject({ actorName: "Wendlley", before: 25, after: null, reason: "Back to normal" });
  });

  it("an Editor sets a one-channel value and restores a client change; both logged", async () => {
    const w = world();
    w.deps.signInAs(w.wendlley);
    expect((await w.save({ scope: "client_channel", clientId: w.muji.id, channel: "meta" }, 20)).status).toBe(201);
    const [set] = await w.deps.changeLog.list();
    expect((await w.restore(set.id)).status).toBe(201);
    expect(exceptionsOf(await w.deps.settingsStore.list())).toHaveLength(0);
    const [latest] = await w.deps.changeLog.list();
    expect(latest).toMatchObject({ action: "restored", actorName: "Wendlley" });
  });
});

describe("Editors can't change the normal values (done scenario 2, checked on the server)", () => {
  it.each([
    ["the normal value", { scope: "global" } as Target],
    ["a size band", { scope: "size_band", sizeBand: "medium" } as Target],
  ])("an Editor gets 403 changing %s", async (_n, target) => {
    const w = world();
    w.deps.signInAs(w.wendlley);
    expect((await w.save(target, 30)).status).toBe(403);
    expect(w.deps.records.log).toHaveLength(0);
  });

  it("an Editor can't restore a change to the normal value", async () => {
    const w = world();
    w.deps.signInAs(w.joe);
    await w.save({ scope: "global" }, 20);
    w.deps.signInAs(w.wendlley);
    expect((await w.restore(1)).status).toBe(403);
  });

  it("a Viewer can't set a client's value", async () => {
    const w = world();
    w.deps.signInAs(w.viewer);
    expect((await w.save({ scope: "client", clientId: w.muji.id }, 25)).status).toBe(403);
  });
});

describe("Settings groups, search and Only changed", () => {
  it("every setting sits in one of the six groups", () => {
    const ids = SETTING_GROUPS.map((g) => g.id) as string[];
    expect(SETTING_GROUPS.map((g) => g.name)).toEqual(["Pacing", "KPI alerts", "Budgets", "Winners and suggestions", "Slack and alerts", "Connections and safety"]);
    for (const d of CATALOGUE) expect(ids).toContain(d.group);
  });

  it("Find a setting matches the name, help or group, ignoring case", () => {
    const hits = CATALOGUE.filter((d) => matchesSearch(d, "OVER BY")).map((d) => d.key);
    expect(hits).toEqual(["pacing.criticalOverspend", "pacing.forecastOverspend"]);
    expect(CATALOGUE.filter((d) => matchesSearch(d, "connections")).length).toBeGreaterThan(0);
  });

  it("Only changed keeps settings changed from the default or with an exception", async () => {
    const w = world();
    const def = CATALOGUE.find((d) => d.key === KEY)!;
    expect(changedOrExcepted(def, [])).toBe(false);
    expect(changedOrExcepted(def, [{ key: KEY, target: { scope: "global" }, value: 15 }])).toBe(false);
    expect(changedOrExcepted(def, [{ key: KEY, target: { scope: "global" }, value: 20 }])).toBe(true);
    expect(changedOrExcepted(def, [{ key: KEY, target: { scope: "client", clientId: w.muji.id }, value: 25 }])).toBe(true);
  });
});

describe("team set-up (done scenario 3)", () => {
  it("Joe makes Sophie an Editor, links her Slack user and marks her AM and escalation contact; she's in escalations and gets her own AM thread", async () => {
    const w = world();
    w.deps.signInAs(w.joe);
    const sophie = w.deps.seed({ email: "sophie@aperitif.agency", role: "viewer" });
    const res = await updateUser(json({ role: "editor", slackUserId: "u04sophie1", isAccountManager: true, isEscalationContact: true }, "PATCH"), w.deps, { id: sophie.id });
    expect(res.status).toBe(200);

    const users = await w.deps.users.list();
    const clients = await w.deps.clients.list();
    const contacts = escalationContacts(users);
    expect(contacts.map((u) => u.email)).toEqual(["sophie@aperitif.agency"]);
    expect(slackTag(contacts[0])).toBe("<@U04SOPHIE1>");
    const threads = amThreads(users, clients);
    expect(threads.map((t) => [t.user.email, t.clients.map((c) => c.name).sort()])).toEqual([["sophie@aperitif.agency", ["Seeded Pinterest Co.", "White & Co."]]]);
  });

  it("a deactivated person drops out of escalations and AM threads", async () => {
    const w = world();
    w.deps.signInAs(w.joe);
    const sophie = w.deps.seed({ email: "sophie@aperitif.agency", role: "editor" });
    await updateUser(json({ isAccountManager: true, isEscalationContact: true }, "PATCH"), w.deps, { id: sophie.id });
    await updateUser(json({ active: false }, "PATCH"), w.deps, { id: sophie.id });
    const users = await w.deps.users.list();
    expect(escalationContacts(users)).toHaveLength(0);
    expect(amThreads(users, await w.deps.clients.list())).toHaveLength(0);
  });

  it("refuses a Slack user that isn't a member ID", async () => {
    const w = world();
    w.deps.signInAs(w.joe);
    expect((await updateUser(json({ slackUserId: "@sophie" }, "PATCH"), w.deps, { id: w.viewer.id })).status).toBe(400);
  });

  it("matches HubSpot's AM to a person by full name, first name or email", () => {
    expect(isTheirClient({ name: "Sophie Lee", email: "s@x.com" }, "Sophie")).toBe(true);
    expect(isTheirClient({ name: null, email: "sophie.qa@example.com" }, "Sophie")).toBe(true);
    expect(isTheirClient({ name: "Wendlley", email: "w@x.com" }, "Sophie")).toBe(false);
    expect(isTheirClient({ name: "Sophie", email: "s@x.com" }, null)).toBe(false);
    const w = world();
    expect(clientsOf({ name: "Wendlley", email: "w@x.com" }, [w.muji, w.white]).map((c) => c.name)).toEqual(["MUJI"]);
  });
});
